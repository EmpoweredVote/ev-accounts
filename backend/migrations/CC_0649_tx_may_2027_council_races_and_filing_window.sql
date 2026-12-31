-- CC_0649 — races.filing_opens / filing_closes / filing_source_url, and the May 1, 2027 council
--           races of Allen, Plano and McKinney, Texas.
--
-- @profile-decision: no-newcomer — seats and dates only; nobody is seated and no candidate is written.
--
-- WHY. The elections API shows a general election until December 31 of its year. Our newest Texas
-- election is 2026-11-03, so from 2027-01-01 UTC the Elections tab for these cities has nothing to
-- show. Their next election is ordered and dated, but nobody can file for it before 2027-01-13. A
-- race with no candidates was indistinguishable from a race we had not loaded, so clients hide it.
-- The filing window is what tells the two apart: a race that carries one is safe to show empty.
--
-- SOURCES, each page fetched and read 2026-12-30:
--   Allen     https://www.allentx.gov/government/city_secretary/elections/index.php
--             "Place Nos. 1,3 and 5"; first day to file Wednesday, Jan. 13; last day Friday,
--             Feb. 12 by 5 p.m.; Election Day Saturday, May 1.
--   Plano     https://www.plano.gov/elections
--             "City Council Places 1, 3, 5, and 7"; first day to file January 13, 2027; last day
--             February 12, 2027.
--   McKinney  https://www.mckinneytexas.org/2084/2027-General-Election
--             "District 2", "District 4", "At Large 2", on May 1, 2027. The city page gives NO
--             filing dates. The dates stored are the Texas Secretary of State's for every local
--             political subdivision's May 1, 2027 general election, and filing_source_url on those
--             three rows is the Secretary of State's page, not the city's:
--             https://www.sos.state.tx.us/elections/voter/important-election-dates.shtml
--
-- NOT HERE: McKinney's special recall election of the same day (Mayor, District 1, District 3,
-- At-Large 1). A recall is a yes/no question about a sitting member and `races` has no shape for it.
--
-- ORDER OF RELEASE: the essentials client that understands a filing window ships FIRST. An older
-- client drops the November list as soon as an upcoming election exists, then hides every race with
-- no candidates, so these rows alone would give it a blank tab.
--
-- Overwrites nothing. Idempotent. Rollback: delete the election by name + date (races cascade),
-- then drop the constraint and the three columns.

BEGIN;

ALTER TABLE essentials.races
  ADD COLUMN IF NOT EXISTS filing_opens      date,
  ADD COLUMN IF NOT EXISTS filing_closes     date,
  ADD COLUMN IF NOT EXISTS filing_source_url text;

COMMENT ON COLUMN essentials.races.filing_opens IS
  'First day a candidate can file for this race, as published. NULL = not known.';
COMMENT ON COLUMN essentials.races.filing_closes IS
  'Last day a candidate can file for this race, as published. Non-NULL lets a client show the race before anyone has filed.';
COMMENT ON COLUMN essentials.races.filing_source_url IS
  'Official page the filing dates were read from. Served to voters as a link.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'races_filing_window_check' AND conrelid = 'essentials.races'::regclass
  ) THEN
    -- Dates never travel without the page they came from, and a window cannot run backwards.
    ALTER TABLE essentials.races ADD CONSTRAINT races_filing_window_check CHECK (
      (filing_opens IS NULL AND filing_closes IS NULL)
      OR (filing_source_url IS NOT NULL
          AND (filing_opens IS NULL OR filing_closes IS NULL OR filing_opens <= filing_closes))
    );
  END IF;
END $$;

INSERT INTO essentials.elections (name, election_date, election_type, jurisdiction_level, state)
VALUES ('2027 Texas Municipal General', DATE '2027-05-01', 'general', 'city', 'TX')
ON CONFLICT (name, election_date, state) DO NOTHING;

-- NOT EXISTS, not ON CONFLICT: the unique key includes primary_party, and NULLs never conflict.
INSERT INTO essentials.races
  (election_id, office_id, position_name, seats, filing_opens, filing_closes, filing_source_url)
SELECT e.id, v.office_id::uuid, v.position_name, 1, DATE '2027-01-13', DATE '2027-02-12', v.src
FROM essentials.elections e
CROSS JOIN (VALUES
  ('4cf710dc-ed92-4d0b-add9-932b2e9a820a', 'Allen Council Member Place 1',
     'https://www.allentx.gov/government/city_secretary/elections/index.php'),
  ('8f335409-4356-4f2c-bd84-10b556fb205b', 'Allen Council Member Place 3',
     'https://www.allentx.gov/government/city_secretary/elections/index.php'),
  ('688c0516-4989-473c-9413-148a9826c38f', 'Allen Council Member Place 5',
     'https://www.allentx.gov/government/city_secretary/elections/index.php'),
  ('accd6a5f-decf-490c-a9b1-fa91a51fcb72', 'Plano Council Member Place 1', 'https://www.plano.gov/elections'),
  ('712e365e-ab99-4350-851c-6143047d23a7', 'Plano Council Member Place 3', 'https://www.plano.gov/elections'),
  ('06c6d9e0-b102-41c1-9360-65a05f402174', 'Plano Council Member Place 5', 'https://www.plano.gov/elections'),
  ('b0121186-a0d8-4dca-8603-8389b66b394e', 'Plano Council Member Place 7', 'https://www.plano.gov/elections'),
  ('23908592-8071-4c4d-8bca-0800995f3951', 'McKinney Council Member District 2',
     'https://www.sos.state.tx.us/elections/voter/important-election-dates.shtml'),
  ('ce58d875-c2a2-4fc9-b367-1ff2eba98a06', 'McKinney Council Member District 4',
     'https://www.sos.state.tx.us/elections/voter/important-election-dates.shtml'),
  ('e810df94-d368-451a-9e40-1e0cc0cf3ba1', 'McKinney Council Member At-Large Place 2',
     'https://www.sos.state.tx.us/elections/voter/important-election-dates.shtml')
) AS v(office_id, position_name, src)
WHERE e.name = '2027 Texas Municipal General' AND e.election_date = DATE '2027-05-01' AND e.state = 'TX'
  AND NOT EXISTS (
    SELECT 1 FROM essentials.races r WHERE r.election_id = e.id AND r.office_id = v.office_id::uuid
  );

-- Post-verify: each race must sit on the office its own name describes, in its own city. A wrong
-- office_id would otherwise publish one city's seat under another's name and still count to ten.
DO $$
DECLARE
  n_all int;
  n_good int;
BEGIN
  SELECT count(*),
         count(*) FILTER (
           WHERE r.position_name = split_part(replace(g.name, 'City of ', ''), ',', 1) || ' ' || o.title
             AND g.geo_id IN ('4801924', '4858016', '4845744')
             AND r.filing_opens = DATE '2027-01-13'
             AND r.filing_closes = DATE '2027-02-12'
             AND r.filing_source_url LIKE 'https://%'
         )
    INTO n_all, n_good
  FROM essentials.races r
  JOIN essentials.elections e ON e.id = r.election_id
  LEFT JOIN essentials.offices o ON o.id = r.office_id
  LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
  LEFT JOIN essentials.governments g ON g.id = ch.government_id
  WHERE e.name = '2027 Texas Municipal General' AND e.election_date = DATE '2027-05-01' AND e.state = 'TX';

  IF n_all <> 10 OR n_good <> 10 THEN
    RAISE EXCEPTION 'CC_0649: expected 10 races on their own offices, found % (% correct)', n_all, n_good;
  END IF;
END $$;

COMMIT;
