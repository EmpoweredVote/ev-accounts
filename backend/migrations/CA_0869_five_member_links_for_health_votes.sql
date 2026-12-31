-- CA_0869_five_member_links_for_health_votes.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-31 (healthcare, Season 3 draft).
--
-- WHY: five people have votes on file that the research tools rightly refuse to tie to them.
--   - Melissa Bean (IL) and Mike Rogers (MI): the Congress number is linked by name only (CA_0467, "no seat to check").
--   - Brandy Fluker-Reid (MA), Deanna Gordon (KY), Patty Marie Stinson (GA): the trusted ids are there, but the roll calls
--     print the name the member held on the day of the vote, and no other name is on file.
--
-- PROOF (read 2026-12-31 unless a date is given). A name match alone is never a link (ADR 0009).
--   Bean, B001253
--     - https://history.house.gov/People/Listing/B/BEAN,-Melissa-L--(B001253)/ (the number is in the address): "BEAN, Melissa
--       L., a Representative from Illinois ... One Hundred Ninth Congress and to the two succeeding Congresses (January 3,
--       2005-January 3, 2011)".
--     - https://www.melissabeanforcongress.com/ (own site of the 2026 candidate): "Melissa Bean is back, running again to be
--       your Representative from Illinois' 8th District". Our row holds the Illinois House seat from 2027-01-03.
--   Rogers, R000572 (not R000575, the member from Alabama)
--     - https://history.house.gov/People/Listing/R/ROGERS,-Mike-(R000572)/ : "ROGERS, Mike, A Representative from Michigan ...
--       United States Army, 1985-1989; Federal Bureau of Investigation, 1989-1994 ... (January 3, 2001-January 3, 2015) ...
--       chair, Permanent Select Committee on Intelligence".
--     - own site of the Michigan Senate candidate, rogersforsenate.com (read 2026-12-27): "Mike Rogers served as House
--       Intelligence Chair during the Bin Laden raid. He also worked as a street agent in the FBI".
--   Fluker-Reid, "Brandy Fluker Oakley"
--     - https://malegislature.gov/Legislators/Profile/BFO1/192 (read 2026-12-29): "Representative Brandy Fluker Oakley ...
--       Served 2021 - 2024"; https://malegislature.gov/Legislators/Profile/BFR1 : "Representative Brandy Fluker-Reid ...
--       12th Suffolk". LegiScan 22733 (trusted link) carries both names for the one seat, HD-12-SUF.
--   Gordon, "Deanna Frazier" and "Deanna Frazier Gordon"
--     - https://legislature.ky.gov/Legislators/Pages/Legislator-Profile.aspx?DistrictNumber=81 : "Representative Deanna
--       Gordon ... Service House 2019 - Present".
--     - https://apps.legislature.ky.gov/minutes/bank_ins/190821OK.PDF (August 2019): "Representatives ... Deanna Frazier";
--       https://apps.legislature.ky.gov/publicservices/pio/release_archive2023.html : "Rep. Deanna Frazier Gordon,
--       R-Richmond". LegiScan 20477 (trusted link) carries both names for the one seat, HD-081.
--   Stinson, "Patty Bentley"
--     - https://www.legis.ga.gov/members/house/811 (member number 811, our trusted link): "Representative Patty Marie Stinson
--       150th District ... Sworn In January 14, 2013"; the archived 2020 page of the same number: "139th District".
--     - LegiScan 15195 (trusted link) carries "Patty Bentley" for HD-139 up to 2022 and "Patty Stinson" for HD-150 after it.
--       The official 2019 roll call on SB 106 prints the member for the 139th.
--
-- WHAT THIS DOES: 2 rows of legislative_politician_id_map go from match_method 'name' to 'manual' with the proof in `source`;
-- 3 politicians get their earlier names in alternate_names. No name shown to voters changes.
--
-- PRIOR VALUES (measured 2026-12-31)
--   id map, Bean B001253 and Rogers R000572: match_method 'name', verified_at 2026-12-04 22:27:53.238+00, source
--     'https://unitedstates.github.io/congress-legislators/ legislators-current.json + legislators-historical.json (read
--     2026-12-04): id and surname agree, no seat to check (CA_0467)' (one line, single spaces).
--   alternate_names of the three: '{}'.
-- ROLLBACK: put those values back. Idempotent: a second run writes 0 rows and the gate passes.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0869_five_member_links_for_health_votes.sql

BEGIN;

CREATE TEMP TABLE ca0869_ids (pid uuid, full_name text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0869_ids VALUES
  ('60f2dcfe-1669-4dee-9c32-a285f4756569', 'Melissa Bean', 'B001253', 'manual: https://history.house.gov/People/Listing/B/BEAN,-Melissa-L--(B001253)/ "BEAN, Melissa L., a Representative from Illinois ... (January 3, 2005-January 3, 2011)"; https://www.melissabeanforcongress.com/ "Melissa Bean is back, running again to be your Representative from Illinois'' 8th District" (read 2026-12-31) (CA_0869)'),
  ('ace0b96d-8ef8-4aca-8928-6848ae430da6', 'Mike Rogers', 'R000572', 'manual: https://history.house.gov/People/Listing/R/ROGERS,-Mike-(R000572)/ "ROGERS, Mike, A Representative from Michigan ... Federal Bureau of Investigation, 1989-1994 ... chair, Permanent Select Committee on Intelligence" (read 2026-12-31); rogersforsenate.com, own site: "Mike Rogers served as House Intelligence Chair ... street agent in the FBI" (read 2026-12-27) (CA_0869)');

CREATE TEMP TABLE ca0869_names (pid uuid, full_name text, legiscan text, names text[]) ON COMMIT DROP;
INSERT INTO ca0869_names VALUES
  ('5c497509-7a9d-492b-ac35-ff37f8fcfb82', 'Brandy Fluker-Reid', '22733', ARRAY['Brandy Fluker Oakley']),
  ('f189cf49-5309-4815-9dbd-3fb8f4c85772', 'Deanna Gordon', '20477', ARRAY['Deanna Frazier', 'Deanna Frazier Gordon']),
  ('70122a4a-afd3-4727-8d27-6ac7a1bc2dda', 'Patty Marie Stinson', '15195', ARRAY['Patty Bentley']);

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM (SELECT pid, full_name FROM ca0869_ids UNION ALL SELECT pid, full_name FROM ca0869_names) r
    LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0869 PRE: wrong person: %', v_bad; END IF;

  -- The number is on this person, by name only (or already done by this file), and on nobody else.
  SELECT string_agg(r.full_name, ', ') INTO v_bad FROM ca0869_ids r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'bioguide' AND m.id_value = r.id_value
                        AND (m.match_method = 'name' OR m.source = r.src));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0869 PRE: Congress number not as reviewed: %', v_bad; END IF;
  SELECT string_agg(r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0869_ids r JOIN essentials.legislative_politician_id_map m ON m.id_type = 'bioguide' AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0869 PRE: number also on someone else: %', v_bad; END IF;

  -- The two people of Congress sit in, or run for, the state the House historian names.
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id JOIN essentials.districts d ON d.id = o.district_id
                  WHERE t.politician_id = '60f2dcfe-1669-4dee-9c32-a285f4756569' AND upper(d.state) = 'IL') THEN
    RAISE EXCEPTION 'CA_0869 PRE: Melissa Bean holds no Illinois term'; END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id JOIN essentials.districts d ON d.id = o.district_id
                  WHERE t.politician_id = 'ace0b96d-8ef8-4aca-8928-6848ae430da6' AND upper(d.state) = 'MI') THEN
    RAISE EXCEPTION 'CA_0869 PRE: Mike Rogers holds no Michigan row'; END IF;

  SELECT string_agg(r.full_name, ', ') INTO v_bad FROM ca0869_names r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'legiscan' AND m.id_value = r.legiscan AND m.match_method IN ('seat', 'id_crosswalk', 'manual'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0869 PRE: the id both names share is not trusted: %', v_bad; END IF;
  SELECT string_agg(r.full_name || ' ' || coalesce(p.alternate_names::text, 'NULL'), ', ') INTO v_bad
    FROM ca0869_names r JOIN essentials.politicians p ON p.id = r.pid
   WHERE NOT (coalesce(p.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[] OR p.alternate_names = r.names);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0869 PRE: other names already on file: %', v_bad; END IF;
  SELECT string_agg(p.full_name || ' ' || p.id, ', ') INTO v_bad
    FROM ca0869_names r CROSS JOIN LATERAL unnest(r.names) n JOIN essentials.politicians p ON lower(p.full_name) = lower(n)
   WHERE p.id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0869 PRE: an earlier name is another person''s name: %', v_bad; END IF;
END $$;

UPDATE essentials.legislative_politician_id_map m
   SET match_method = 'manual', source = r.src, verified_at = now()
  FROM ca0869_ids r
 WHERE m.politician_id = r.pid AND m.id_type = 'bioguide' AND m.id_value = r.id_value AND m.match_method = 'name';

UPDATE essentials.politicians p
   SET alternate_names = r.names
  FROM ca0869_names r
 WHERE p.id = r.pid AND coalesce(p.alternate_names, ARRAY[]::text[]) = ARRAY[]::text[];

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0869_ids r JOIN essentials.legislative_politician_id_map m
      ON m.politician_id = r.pid AND m.id_type = 'bioguide' AND m.id_value = r.id_value
   WHERE m.match_method = 'manual' AND m.source = r.src;
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0869 POST: % of 2 numbers trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM ca0869_names r JOIN essentials.politicians p ON p.id = r.pid WHERE p.alternate_names = r.names;
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0869 POST: % of 3 people hold their earlier names', v_n; END IF;
  RAISE NOTICE 'CA_0869 OK: 2 Congress numbers trusted, 3 people with earlier names';
END $$;

COMMIT;
