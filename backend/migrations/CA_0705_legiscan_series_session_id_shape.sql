-- CA_0705_legiscan_series_session_id_shape.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10.
--
-- =============================================================================
-- CA_0705: a LegiScan session row may name one bill-number series of a dataset (`<id>:<from>-<to>`)
-- =============================================================================
-- WHY: 9x TN item 3 (follow-ups run 3, B3; PR #2152). Tennessee's LegiScan General Assembly dataset 1777 also holds the
-- 112th First Extraordinary Session (January 2021) as its 7000 series; Open States holds none of it. The crosswalk row
-- `TN 112S1 … 1777 legiscan … [series 7000-7999]` loads only that series (legiscan-disk-import.ts --series), into a
-- session of its own whose external_id is `1777:7000-7999` (crosswalk.ts legiscanSessionExternalId), so it never shares
-- the dataset's own row `1777` that the weekly job and the other tools key on. CA_0480's CHECK allowed digits only, so the
-- writer (billHistoryWrite.ts sessionIdShapeOk, which mirrors the CHECK) refused it and the apply rolled back.
--
-- WHAT THIS DOES (a constraint only; no row is written, so there are no old values to record):
--   legislative_sessions_external_id_shape: source 'legiscan' -> external_id is 1-6 digits below 900001 (as CA_0480),
--   optionally followed by `:<from>-<to>` (digits, from <= to). The made-up-id rule is unchanged: the id part must be
--   below 900001 either way. source 'openstates' unchanged. The cast runs only on a value the regex proved is digits (CASE).
--   Re-adding the CHECK validates the existing rows: legislative_sessions is a small table (a few hundred rows), so the
--   scan is negligible. Idempotent: dropped if present and added again.
--
-- GATE (post-verify, below): the constraint exists; a control inside the gate requires that `900001`,
--   `900001:7000-7999`, `1777:7999-7000`, `1777:7000` and `1777:x-y` are refused by this constraint and `899999` and
--   `899999:7000-7999` are accepted (each attempt in its own sub-block, rolled back). Watched failing first: run against
--   the database before this file (CA_0480's CHECK), the control refused `899999:7000-7999`.
-- =============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

ALTER TABLE essentials.legislative_sessions DROP CONSTRAINT IF EXISTS legislative_sessions_external_id_shape;
ALTER TABLE essentials.legislative_sessions ADD CONSTRAINT legislative_sessions_external_id_shape CHECK (
  CASE WHEN source = 'legiscan' THEN
            CASE WHEN external_id ~ '^[1-9][0-9]{0,5}$' THEN external_id::integer < 900001
                 WHEN external_id ~ '^[1-9][0-9]{0,5}:[0-9]{1,6}-[0-9]{1,6}$' THEN
                      split_part(external_id, ':', 1)::integer < 900001
                      AND split_part(split_part(external_id, ':', 2), '-', 1)::integer
                          <= split_part(split_part(external_id, ':', 2), '-', 2)::integer
                 ELSE false END
       WHEN source = 'openstates' THEN external_id ~ '^openstates:.+'
       ELSE true END);

DO $$
DECLARE
  n int;
  got text;
  v text;
BEGIN
  SELECT count(*) INTO n FROM pg_constraint
   WHERE conrelid = 'essentials.legislative_sessions'::regclass AND conname = 'legislative_sessions_external_id_shape';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0705 gate: constraint missing'; END IF;

  FOREACH v IN ARRAY ARRAY['900001', '900001:7000-7999', '1777:7999-7000', '1777:7000', '1777:x-y'] LOOP
    got := NULL;
    BEGIN
      INSERT INTO essentials.legislative_sessions (jurisdiction, name, external_id, source)
      VALUES ('ca0705-control', 'control', v, 'legiscan');
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
    EXCEPTION WHEN check_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
              WHEN raise_exception THEN got := 'accepted';
    END;
    IF got IS DISTINCT FROM 'legislative_sessions_external_id_shape' THEN
      RAISE EXCEPTION 'CA_0705 control: legiscan session % -> %; expected the shape CHECK to refuse it', v, got;
    END IF;
  END LOOP;

  FOREACH v IN ARRAY ARRAY['899999', '899999:7000-7999'] LOOP
    got := NULL;
    BEGIN
      INSERT INTO essentials.legislative_sessions (jurisdiction, name, external_id, source)
      VALUES ('ca0705-control', 'control', v, 'legiscan');
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
    EXCEPTION WHEN check_violation OR unique_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
              WHEN raise_exception THEN got := 'accepted';
    END;
    IF got IS DISTINCT FROM 'accepted' THEN
      RAISE EXCEPTION 'CA_0705 control: legiscan session % refused by %', v, got;
    END IF;
  END LOOP;

  SELECT count(*) INTO n FROM essentials.legislative_sessions WHERE jurisdiction = 'ca0705-control';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0705 gate: % control session row(s) left', n; END IF;

  RAISE NOTICE 'CA_0705 gate: shape CHECK present; made-up and malformed series ids refused; real-shaped plain and series ids accepted';
END $$;

COMMIT;
