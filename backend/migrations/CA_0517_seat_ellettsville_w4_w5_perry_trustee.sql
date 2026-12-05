-- CA_0517 — Monroe County IN: seat Ellettsville Town Council Wards 4 and 5 (Dan Swafford, Pam Samples) and the Perry
-- Township Trustee (Leon Gordon). Created 2026-12-05 with Chris Andrews. Steward slot CA_0517.
--
-- WHY
--   - Ellettsville Ward 4 and Ward 5 had no office_terms row at all, so both seats were invisible (two of the 238 unflagged
--     offices_missing_terms). CA_0507 put them on the town-wide 'Ellettsville' row beside the seated Wards 1-3.
--   - Perry Township Trustee's only term is Dan Combs', closed 2026-01-06 (migration 1824: he died that day), so the
--     office has no current holder: one of the two DEAD_GEOGRAPHY in|LOCAL_EXEC entries in the reachability baseline.
--
-- SOURCES (each opened and read 2026-12-05)
--   - Ellettsville: the town's own council page, https://ellettsville.in.us/council/ — "Dan Swafford R 4 Years Start
--     01-01-2023 to 12/31/2026 Ward 4" and "Pam Samples R 4 Years Start 01-01-2023 to 12/31/2026 Ward 5". Monroe County
--     GIS (gis.co.monroe.in.us .../Ellettsville_Wards/FeatureServer/0) names the same two members for Wards 4 and 5
--     ('Dan Swafford', 'Pamela Samples'). Names are the town's spelling.
--   - Perry: B Square Bulletin, "Gordon sworn in as Perry Township trustee after caucus pick, transition starts" (Dave
--     Askins, published 2026-02-04; "sworn in Tuesday"; oath photo captioned Feb. 3, 2026) after the Democratic Party's
--     2026-01-31 vacancy caucus. The county's township trustee page
--     (https://www.in.gov/counties/monroe/community-services/township-trustee-and-fire-department) lists Leon Gordon as the
--     Perry trustee. He is the existing politician row 7f3c23d7 (the 2026 Perry trustee candidate), the only row of that
--     name.
--
-- WHAT
--   1. INSERT two politicians, Dan Swafford and Pam Samples (no row of either name exists; two FEC committee rows,
--      'SWAFFORD OAKLAND CITY COUNCIL 2010, DANIEL' and 'SAMPLES FOR COUNCIL 2019, MEL', are other people and untouched).
--   2. seat_officeholder: Swafford on Ward 4 and Samples on Ward 5 from 2023-01-01 (day precision, the town's date), then
--      term_end 2026-12-31 on both (the town's date; seat_officeholder takes no end).
--   3. seat_officeholder: Gordon on the Perry trustee office from 2026-02-03, how_started 'appointed' (caucus). Combs'
--      term already ends 2026-01-06, so the helper finds no open predecessor and closes nothing; the 2026-01-07..02-02
--      vacancy stays implicit. is_vacant is already false on all three offices; vacant_since is set NULL anyway.
--
-- NOT DONE, on purpose
--   - The 2026 winners (Andrew Henry, Ward 4; Marv Ulmet, Ward 5) are not seated from 2027-01-01: no certified Monroe County
--     November 2026 result was found. On 2027-01-01 Wards 4 and 5 fall back to no holder; the Ellettsville row stays seated
--     through Wards 1-3, so no reachability bucket reappears.
--   - Polk Township Trustee stays unseated: the county trustee page names Scott Smith as Polk trustee AND lists Scott Smith
--     among the Polk board members, while the State Board of Accounts' Nov 2022 report (B60429) has Christopher Spiek as
--     trustee and Scott Smith on the board (which is where we hold him). The current trustee is not settled.
--   - Perry's second trustee office (a8c9cc56, the race office CA_0471 moved onto the district) is not merged.
--
-- MEASURED 2026-12-05, before: drift 276 / 38 / 238 (total / flagged / unflagged), Wards 4 and 5 among the unflagged.
--
-- GATE
--   Pre: Wards 4/5 have no term and are not flagged vacant; the Perry office's only term is Combs' (ending 2026-01-06);
--   no politician named Dan Swafford or Pam Samples exists; Gordon's row is the only 'Leon Gordon'.
--   Post: office_current_holder names Swafford, Samples, Gordon on the three offices; the two Ellettsville terms end
--   2026-12-31; Combs' term is unchanged; drift falls by exactly 2 unflagged and 0 flagged (nothing else moved).
--   Tamper controls, one change each, each watched failing on its own gate (dry runs 2026-12-05):
--     Ward 4 id pointed at the Perry race office -> pre; a 'Dan Swafford' planted first -> pre (namesake);
--     term_end not set -> post (end dates); Gordon seated on the race office -> post (holders);
--     Combs' term end moved -> post (predecessor); an unrelated office's term removed -> post (drift delta).
--
-- APPLY, from backend/:  node scripts/apply-migration-file.mjs migrations/CA_0517_seat_ellettsville_w4_w5_perry_trustee.sql
-- After: lower the drift baseline 238 -> 236 in the docs, and DEAD_GEOGRAPHY in|LOCAL_EXEC 2 -> 1 in
-- data/address-reachability-baseline.json, as measured (same PR).
-- IDEMPOTENT: a second run fails the pre-check (the offices then carry terms).

BEGIN;

CREATE TEMP TABLE _ca0517_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
CREATE TEMP TABLE _ca0517_combs ON COMMIT DROP AS SELECT * FROM essentials.office_terms WHERE id = 'f12f0e40-67a0-4afb-9298-84176ff5f0a2'::uuid;

-- Pre-check.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid) AND NOT o.is_vacant
     AND o.title IN ('Ellettsville Town Council Ward 4', 'Ellettsville Town Council Ward 5')
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0517: only % of 2 Ellettsville Ward 4/5 offices are termless and unflagged', n; END IF;

  SELECT count(*) INTO n FROM essentials.office_terms t WHERE t.office_id = '6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a'::uuid;
  IF n <> 1 OR NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.id = 'f12f0e40-67a0-4afb-9298-84176ff5f0a2'::uuid
                             AND t.office_id = '6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a'::uuid AND t.term_end = DATE '2026-01-06') THEN
    RAISE EXCEPTION 'CA_0517: the Perry trustee office should carry only Combs'' term ending 2026-01-06 (% terms)', n;
  END IF;
  IF (SELECT title FROM essentials.offices WHERE id = '6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a'::uuid) IS DISTINCT FROM 'Monroe County: Perry Township Trustee' THEN
    RAISE EXCEPTION 'CA_0517: % is not the Perry trustee office', '6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a';
  END IF;

  SELECT count(*) INTO n FROM essentials.politicians WHERE lower(full_name) IN ('dan swafford', 'daniel swafford', 'pam samples', 'pamela samples');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0517: % politician row(s) already named Swafford/Samples: seat that row, do not add one', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE lower(full_name) = 'leon gordon';
  IF n <> 1 OR NOT EXISTS (SELECT 1 FROM essentials.politicians WHERE id = '7f3c23d7-3878-4735-9e2c-a805413a9c6b'::uuid AND full_name = 'Leon Gordon') THEN
    RAISE EXCEPTION 'CA_0517: expected exactly one Leon Gordon, row 7f3c23d7 (% found)', n;
  END IF;
END $$;

-- 1. The two Ellettsville members.
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
VALUES
  ('7a4f6799-02c2-495b-9138-c9efca56f221'::uuid, 'Dan Swafford', 'Dan', 'Swafford', true, 'ellettsville.in.us/council/ read 2026-12-05: Ward 4, 4 years, Start 01-01-2023 to 12/31/2026; Monroe County GIS Ellettsville_Wards layer names the same member | CA_0517', 'manual'),
  ('e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid, 'Pam Samples', 'Pam', 'Samples', true, 'ellettsville.in.us/council/ read 2026-12-05: Ward 5, 4 years, Start 01-01-2023 to 12/31/2026; Monroe County GIS Ellettsville_Wards layer names the same member | CA_0517', 'manual');

-- 2. Seat them.
SELECT essentials.seat_officeholder('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, '7a4f6799-02c2-495b-9138-c9efca56f221'::uuid, DATE '2023-01-01', 'ellettsville.in.us/council/ read 2026-12-05: Ward 4, 4 years, Start 01-01-2023 to 12/31/2026; Monroe County GIS Ellettsville_Wards layer names the same member | CA_0517');
SELECT essentials.seat_officeholder('adccb33f-579b-4378-975a-c6762fd47eb0'::uuid, 'e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid, DATE '2023-01-01', 'ellettsville.in.us/council/ read 2026-12-05: Ward 5, 4 years, Start 01-01-2023 to 12/31/2026; Monroe County GIS Ellettsville_Wards layer names the same member | CA_0517');

-- Their terms end on the published date (the town page): the 2026 winners take office 2027-01-01.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-31'
 WHERE office_id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid) AND term_start = DATE '2023-01-01' AND term_end IS NULL
   AND politician_id IN ('7a4f6799-02c2-495b-9138-c9efca56f221'::uuid, 'e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid);

-- 3. Perry: Gordon from his oath.
SELECT essentials.seat_officeholder('6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a'::uuid, '7f3c23d7-3878-4735-9e2c-a805413a9c6b'::uuid, DATE '2026-02-03', 'bsquarebulletin.com ''Gordon sworn in as Perry Township trustee after caucus pick'' (Dave Askins, 2026-02-04; oath photographed 2026-02-03) after the 2026-01-31 Democratic vacancy caucus; Monroe County township trustee page (in.gov/counties/monroe) lists Leon Gordon, Perry, read 2026-12-05 | CA_0517', 'appointed');
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid, '6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a'::uuid);

-- Post-verify.
DO $$
DECLARE n int; d record; b record;
BEGIN
  SELECT count(*) INTO n FROM (VALUES ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, '7a4f6799-02c2-495b-9138-c9efca56f221'::uuid), ('adccb33f-579b-4378-975a-c6762fd47eb0'::uuid, 'e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid), ('6dd8a7fd-90a0-45c8-8fbc-d02e06ef103a'::uuid, '7f3c23d7-3878-4735-9e2c-a805413a9c6b'::uuid)) v(o, p)
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = v.o) = ARRAY[v.p];
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0517: only % of 3 offices name their new holder', n; END IF;

  SELECT count(*) INTO n FROM essentials.office_terms
   WHERE office_id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid) AND term_start = DATE '2023-01-01' AND term_end = DATE '2026-12-31';
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0517: only % of 2 Ellettsville terms run 2023-01-01..2026-12-31', n; END IF;

  IF (SELECT row_to_json(t)::text FROM essentials.office_terms t WHERE id = 'f12f0e40-67a0-4afb-9298-84176ff5f0a2'::uuid)
     IS DISTINCT FROM (SELECT row_to_json(c)::text FROM _ca0517_combs c) THEN
    RAISE EXCEPTION 'CA_0517: Combs'' term changed';
  END IF;

  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO d
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca0517_drift;
  IF d.unflagged <> b.unflagged - 2 OR d.flagged <> b.flagged THEN
    RAISE EXCEPTION 'CA_0517: drift % / % / % -> % / % / % (expected unflagged -2, flagged unchanged)',
      b.total, b.flagged, b.unflagged, d.total, d.flagged, d.unflagged;
  END IF;

  RAISE NOTICE 'CA_0517: Swafford (W4), Samples (W5), Gordon (Perry trustee) seated; drift % / % / % -> % / % / %',
    b.total, b.flagged, b.unflagged, d.total, d.flagged, d.unflagged;
END $$;

COMMIT;
