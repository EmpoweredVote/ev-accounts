-- CA_0871: Ellettsville, Indiana, town council: the five ward seats are now called districts.
--
-- WHY. Richland Township merged into the town on 2027-01-01. The final plan of reorganization (June 2026, approved by
-- the voters on 2026-11-03; a scan, read 2026-12-31) says: "The Reorganized Town shall consist of five voting districts
-- instead of wards", and its position schedule lists District 1 to District 5.
--   https://ellettsvillerichlandinfo.org/wp-content/uploads/2026/06/Reorg-Plan-Final-6.22.2026-DLGF.pdf
--
-- OVERWRITTEN VALUES, essentials.offices.title:
--   4811f04a-acc0-4345-85a7-5dce621025be  'Ellettsville Town Council - Ward 1'
--   c309930d-b795-45e8-9db0-2e6deabbebd3  'Ellettsville Town Council - Ward 2'
--   2494f42e-e58f-4411-8553-171788be9dc1  'Ellettsville Town Council - Ward 3'
--   7616b007-4e0d-4617-a80f-037ad30fc55a  'Ellettsville Town Council Ward 4'   (no dash; the new title has one, like the rest)
--   adccb33f-579b-4378-975a-c6762fd47eb0  'Ellettsville Town Council Ward 5'   (same)
-- To undo, write these back.
--
-- NOT CHANGED: the 2026 races keep "Ward 4" and "Ward 5", the names on those ballots. The two empty chambers named after
--   Wards 2 and 3 hold no office. No seat, holder or term changes.

BEGIN;

CREATE TEMP TABLE _ell ON COMMIT DROP AS
SELECT v.id::uuid AS id, v.old, 'Ellettsville Town Council - District ' || v.n AS new FROM (VALUES
  ('4811f04a-acc0-4345-85a7-5dce621025be', 'Ellettsville Town Council - Ward 1', 1),
  ('c309930d-b795-45e8-9db0-2e6deabbebd3', 'Ellettsville Town Council - Ward 2', 2),
  ('2494f42e-e58f-4411-8553-171788be9dc1', 'Ellettsville Town Council - Ward 3', 3),
  ('7616b007-4e0d-4617-a80f-037ad30fc55a', 'Ellettsville Town Council Ward 4', 4),
  ('adccb33f-579b-4378-975a-c6762fd47eb0', 'Ellettsville Town Council Ward 5', 5)) AS v(id, old, n);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _ell e JOIN essentials.offices o ON o.id = e.id AND o.title IN (e.old, e.new);
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0871 P1: % of 5 seats carry the expected title', n; END IF;
END $$;

UPDATE essentials.offices o SET title = e.new FROM _ell e WHERE o.id = e.id AND o.title = e.old;

DO $$
DECLARE n int; w int;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE o.title ILIKE '%ward%') INTO n, w FROM essentials.offices o
   WHERE o.chamber_id = 'b7146e4d-eb32-4cca-aaca-d9e33206cdc9';
  IF n <> 7 OR w <> 0 THEN RAISE EXCEPTION 'CA_0871 V1: the council has % seats (expected 7), % still called a ward', n, w; END IF;
  SELECT count(DISTINCT o.title) INTO n FROM _ell e JOIN essentials.offices o ON o.id = e.id AND o.title = e.new;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0871 V2: % of 5 seats have their own district title', n; END IF;
END $$;

COMMIT;
