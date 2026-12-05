-- CA_0517 — Ellettsville IN: seat Town Council Wards 4 and 5 (Dan Swafford, Pam Samples). Created 2026-12-05 with Chris
-- Andrews. Steward slot CA_0517.
--
-- WHY
--   - Ellettsville Ward 4 and Ward 5 had no office_terms row at all, so both seats were invisible (two of the 238 unflagged
--     offices_missing_terms). CA_0507 put them on the town-wide 'Ellettsville' row beside the seated Wards 1-3.
--   (Perry and Polk township trustees were seated by CA_0497, PR #1836, applied 2026-12-05 while this file was in
--   dry-run; this file first carried Perry too and its pre-check refused when CA_0497 had landed. Perry was removed.)
--
-- SOURCES (each opened and read 2026-12-05)
--   - Ellettsville: the town's own council page, https://ellettsville.in.us/council/ — "Dan Swafford R 4 Years Start
--     01-01-2023 to 12/31/2026 Ward 4" and "Pam Samples R 4 Years Start 01-01-2023 to 12/31/2026 Ward 5". Monroe County
--     GIS (gis.co.monroe.in.us .../Ellettsville_Wards/FeatureServer/0) names the same two members for Wards 4 and 5
--     ('Dan Swafford', 'Pamela Samples'). Names are the town's spelling.
--
-- WHAT
--   1. INSERT two politicians, Dan Swafford and Pam Samples (no row of either name exists; two FEC committee rows,
--      'SWAFFORD OAKLAND CITY COUNCIL 2010, DANIEL' and 'SAMPLES FOR COUNCIL 2019, MEL', are other people and untouched).
--   2. seat_officeholder: Swafford on Ward 4 and Samples on Ward 5 from 2023-01-01 (day precision, the town's date), then
--      term_end 2026-12-31 on both (the town's date; seat_officeholder takes no end).
--   is_vacant is already false on both offices; vacant_since is set NULL anyway.
--
-- NOT DONE, on purpose
--   - The 2026 winners (Andrew Henry, Ward 4; Marv Ulmet, Ward 5) are not seated from 2027-01-01: no certified Monroe County
--     November 2026 result was found. On 2027-01-01 Wards 4 and 5 fall back to no holder; the Ellettsville row stays seated
--     through Wards 1-3, so no reachability bucket reappears.
--
-- MEASURED 2026-12-05, before (after CA_0497): drift 275 / 38 / 237 (total / flagged / unflagged), Wards 4 and 5 among
-- the unflagged.
--
-- GATE
--   Pre: Wards 4/5 have no term and are not flagged vacant; no politician named Dan Swafford or Pam Samples exists.
--   Post: office_current_holder names Swafford and Samples on the two offices; both terms end 2026-12-31; drift falls by
--   exactly 2 unflagged and 0 flagged (nothing else moved).
--   Tamper controls, one change each, each watched failing on its own gate (dry runs 2026-12-05):
--     Ward 4 id pointed at the Perry race office -> pre; a 'Dan Swafford' planted first -> pre (namesake);
--     term_end not set -> post (end dates); an unrelated office's term removed -> post (drift delta).
--     ⚠ No control reaches the holder gate alone: seat_officeholder either seats the given person or raises.
--
-- APPLY, from backend/:  node scripts/apply-migration-file.mjs migrations/CA_0517_seat_ellettsville_w4_w5.sql
-- After: lower the drift baseline in the docs to the measured unflagged count (238 -> 235 with CA_0497's -1), same PR.
-- APPLIED 2026-12-05 (Chris Andrews): drift 275 / 38 / 237 -> 273 / 38 / 235; check:reachability at or below baseline;
-- council-label guard PASS; body-completeness PASS.
-- IDEMPOTENT: a second run fails the pre-check (the offices then carry terms).

BEGIN;

CREATE TEMP TABLE _ca0517_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- Pre-check.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.offices o
   WHERE o.id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid) AND NOT o.is_vacant
     AND o.title IN ('Ellettsville Town Council Ward 4', 'Ellettsville Town Council Ward 5')
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0517: only % of 2 Ellettsville Ward 4/5 offices are termless and unflagged', n; END IF;

  SELECT count(*) INTO n FROM essentials.politicians WHERE lower(full_name) IN ('dan swafford', 'daniel swafford', 'pam samples', 'pamela samples');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0517: % politician row(s) already named Swafford/Samples: seat that row, do not add one', n; END IF;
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

UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid);

-- Post-verify.
DO $$
DECLARE n int; d record; b record;
BEGIN
  SELECT count(*) INTO n FROM (VALUES ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, '7a4f6799-02c2-495b-9138-c9efca56f221'::uuid), ('adccb33f-579b-4378-975a-c6762fd47eb0'::uuid, 'e2dd5485-59e2-4c95-8b87-15b2b03c534c'::uuid)) v(o, p)
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = v.o) = ARRAY[v.p];
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0517: only % of 2 offices name their new holder', n; END IF;

  SELECT count(*) INTO n FROM essentials.office_terms
   WHERE office_id IN ('7616b007-4e0d-4617-a80f-037ad30fc55a'::uuid, 'adccb33f-579b-4378-975a-c6762fd47eb0'::uuid) AND term_start = DATE '2023-01-01' AND term_end = DATE '2026-12-31';
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0517: only % of 2 Ellettsville terms run 2023-01-01..2026-12-31', n; END IF;

  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO d
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca0517_drift;
  IF d.unflagged <> b.unflagged - 2 OR d.flagged <> b.flagged THEN
    RAISE EXCEPTION 'CA_0517: drift % / % / % -> % / % / % (expected unflagged -2, flagged unchanged)',
      b.total, b.flagged, b.unflagged, d.total, d.flagged, d.unflagged;
  END IF;

  RAISE NOTICE 'CA_0517: Swafford (W4), Samples (W5) seated; drift % / % / % -> % / % / %',
    b.total, b.flagged, b.unflagged, d.total, d.flagged, d.unflagged;
END $$;

COMMIT;
