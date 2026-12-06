-- CA_0480_refuse_made_up_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
--
-- =============================================================================
-- CA_0480: the database refuses convert.py's made-up LegiScan-shaped ids
-- =============================================================================
-- WHY: ADR 0009 § 5 (docs/adr/0009-person-id-standard.md). backend/scripts/stage5/openstates/convert.py writes Open
-- States data in LegiScan's file shape for Stage 5 and invents LegiScan-shaped numbers to do it: people from 9000001,
-- sessions from 900001, bills / roll calls / documents from 90000001 (kept in the local
-- .planning/research/legiscan-cache/openstates/id_registry.json). They exist only in those disk folders and must never
-- be stored as LegiScan ids. Until now nothing stopped that. Task ID-4 of the bill-history build-out
-- (.planning/todos/2026-12-03-bill-history-21-id4-refuse-madeup-ids.md). Open States is the primary id for state
-- legislators (ADR 0009) and the preferred bill source (ADR 0010); LegiScan ids stay as a secondary link and as the
-- weekly feed for current sessions, so the guard sits on the 'legiscan' rows.
--
-- REAL RANGES (read-only, 2026-12-05):
--   legislative_politician_id_map, id_type 'legiscan': 4,126 rows, all digits, 262 .. 26,684 (0 at or above 9000001).
--   legiscan_dataset_state.legiscan_session_id: 68 rows, 1,848 .. 2,274.
--   legislative_sessions, source 'legiscan': 68 rows, all digits, max 2,274. No 'openstates' rows yet.
--   legislative_bills, source 'legiscan' (5% TABLESAMPLE, 11,540 rows): all 'legiscan-<n>', n 1,632,403 .. 2,160,905.
--   legislative_votes, external_vote_id 'legiscan-<n>' (0.2% TABLESAMPLE, 20,713 rows): n 569,827 .. 1,729,151.
--   Id map: 0 (id_type, id_value) pairs held by more than one politician -- because CA_0401 (2026-11-19) already
--   made that a rule: unique index uq_leg_id_map_type_value. ADR 0009's 2026-12-04 "correction" said no such rule
--   existed; it read pg_constraint only, and this is an index, not a constraint. So this file adds no unique key; its
--   gate only proves the existing one refuses a shared id. (The table also carries two identical unique indexes on
--   (politician_id, id_type, id_value), uq_leg_pol_id_map and idx_leg_id_map; left alone here.)
--   Every made-up range sits more than 300 times above the highest real id.
--
-- WHAT THIS DOES (constraints only; no row is written, so there are no old values to record):
--   1. legislative_politician_id_map: a 'legiscan' id_value must be 1-7 digits and below 9000001.
--   2. (none: one id on one person is already enforced, see above. A person may still hold many ids -- openstates +
--      bioguide + legiscan ...; the rule is per id, not per person.)
--   3. legiscan_dataset_state: legiscan_session_id between 1 and 900000.
--   4. legislative_sessions: source 'legiscan' -> external_id 1-6 digits below 900001; source 'openstates' ->
--      external_id 'openstates:<identifier>' (ADR 0010: a bare Open States identifier collides with LegiScan's ids).
--   5. legislative_bills (source 'legiscan') and legislative_votes (external_vote_id 'legiscan-…'): the number below
--      90000001. Both are added NOT VALID: they bind every new or changed row from now on, but Postgres does not read
--      the existing 299 MB / 2.9 GB to prove the old rows (the Disk IO budget, ev-cto decision 0038). The samples above
--      are the evidence for the old rows.
--   Every CHECK is written with CASE so the text -> integer cast only runs on a value the regex has already proved
--   is digits (Postgres does not promise left-to-right evaluation of AND / OR).
--   Idempotent: each constraint is dropped if present and added again.
--
-- GATE (post-verify, below): every constraint exists; then a positive control INSIDE the gate tries each made-up id
--   and a duplicate id and requires that each is refused with the expected constraint, and tries a real-shaped id
--   and requires that it is accepted (each attempt in its own sub-block, so nothing it inserts survives).
--   Control watched failing first (2026-12-05): the same control run against the database WITHOUT this file accepted
--   all four made-up ids (person 9000001, dataset session 900001, session 900001, bill and roll call 90000001); the
--   shared-id probe was already refused there, by CA_0401's index.
-- =============================================================================

BEGIN;

-- Adding a constraint takes a brief exclusive lock; give up rather than queue behind a long read of legislative_votes.
SET LOCAL lock_timeout = '10s';

-- 1: the id map
ALTER TABLE essentials.legislative_politician_id_map DROP CONSTRAINT IF EXISTS leg_id_map_legiscan_not_made_up;
ALTER TABLE essentials.legislative_politician_id_map ADD CONSTRAINT leg_id_map_legiscan_not_made_up CHECK (
  CASE WHEN id_type <> 'legiscan' THEN true
       WHEN id_value ~ '^[1-9][0-9]{0,6}$' THEN id_value::integer < 9000001
       ELSE false END);

-- 3: LegiScan dataset bookkeeping
ALTER TABLE essentials.legiscan_dataset_state DROP CONSTRAINT IF EXISTS legiscan_dataset_state_session_not_made_up;
ALTER TABLE essentials.legiscan_dataset_state ADD CONSTRAINT legiscan_dataset_state_session_not_made_up
  CHECK (legiscan_session_id BETWEEN 1 AND 900000);

-- 4: sessions
ALTER TABLE essentials.legislative_sessions DROP CONSTRAINT IF EXISTS legislative_sessions_external_id_shape;
ALTER TABLE essentials.legislative_sessions ADD CONSTRAINT legislative_sessions_external_id_shape CHECK (
  CASE WHEN source = 'legiscan' THEN
            CASE WHEN external_id ~ '^[1-9][0-9]{0,5}$' THEN external_id::integer < 900001 ELSE false END
       WHEN source = 'openstates' THEN external_id ~ '^openstates:.+'
       ELSE true END);

-- 5: bills and member votes (NOT VALID: binds new rows, does not scan old ones)
ALTER TABLE essentials.legislative_bills DROP CONSTRAINT IF EXISTS legislative_bills_legiscan_not_made_up;
ALTER TABLE essentials.legislative_bills ADD CONSTRAINT legislative_bills_legiscan_not_made_up CHECK (
  CASE WHEN source IS DISTINCT FROM 'legiscan' THEN true
       WHEN external_id ~ '^legiscan-[1-9][0-9]{0,7}$' THEN substr(external_id, 10)::integer < 90000001
       ELSE false END) NOT VALID;

ALTER TABLE essentials.legislative_votes DROP CONSTRAINT IF EXISTS legislative_votes_legiscan_not_made_up;
ALTER TABLE essentials.legislative_votes ADD CONSTRAINT legislative_votes_legiscan_not_made_up CHECK (
  CASE WHEN external_vote_id NOT LIKE 'legiscan-%' OR external_vote_id IS NULL THEN true
       WHEN external_vote_id ~ '^legiscan-[1-9][0-9]{0,7}$' THEN substr(external_vote_id, 10)::integer < 90000001
       ELSE false END) NOT VALID;

-- ---------------------------------------------------------------------------
-- Post-verify gate with its own positive control
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pol uuid;
  pol2 uuid;
  held record;
  ses uuid;
  bil uuid;
  n int;
  got text;
BEGIN
  SELECT count(*) INTO n FROM pg_constraint
   WHERE conname IN ('leg_id_map_legiscan_not_made_up',
                     'legiscan_dataset_state_session_not_made_up', 'legislative_sessions_external_id_shape',
                     'legislative_bills_legiscan_not_made_up', 'legislative_votes_legiscan_not_made_up');
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0480 gate: expected 5 constraints, found %', n; END IF;

  SELECT id INTO pol FROM essentials.politicians ORDER BY id LIMIT 1;
  SELECT id INTO pol2 FROM essentials.politicians WHERE id <> pol ORDER BY id LIMIT 1;
  SELECT politician_id, id_type, id_value INTO held FROM essentials.legislative_politician_id_map
   WHERE politician_id <> pol2 ORDER BY id_type, id_value LIMIT 1;
  SELECT id INTO ses FROM essentials.legislative_sessions WHERE source = 'legiscan' ORDER BY id LIMIT 1;
  SELECT id INTO bil FROM essentials.legislative_bills WHERE session_id = ses LIMIT 1;
  IF pol IS NULL OR pol2 IS NULL OR held IS NULL OR ses IS NULL OR bil IS NULL THEN
    RAISE EXCEPTION 'CA_0480 gate: control could not find its fixtures (pol %, pol2 %, held %, session %, bill %)',
      pol, pol2, held, ses, bil;
  END IF;

  -- Each attempt runs in a sub-block; the RAISE at its end rolls the sub-block back whatever happened.
  -- A made-up person id must be refused by the CHECK.
  got := NULL;
  BEGIN
    INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source)
    VALUES (pol, 'legiscan', '9000001', 'manual', 'CA_0480 control');
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'leg_id_map_legiscan_not_made_up' THEN
    RAISE EXCEPTION 'CA_0480 control: legiscan person 9000001 -> % (expected leg_id_map_legiscan_not_made_up); accepted a made-up id', got;
  END IF;

  -- A real-shaped person id must be accepted (8999999 is unused: real ids top out near 27,000).
  got := NULL;
  BEGIN
    INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source)
    VALUES (pol, 'legiscan', '8999999', 'manual', 'CA_0480 control');
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation OR unique_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'accepted' THEN
    RAISE EXCEPTION 'CA_0480 control: real-shaped legiscan person 8999999 refused by %', got;
  END IF;

  -- An id another person already holds must be refused by the unique index CA_0401 made.
  got := NULL;
  BEGIN
    INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source)
    VALUES (pol2, held.id_type, held.id_value, 'manual', 'CA_0480 control');
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation OR unique_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'uq_leg_id_map_type_value' THEN
    RAISE EXCEPTION 'CA_0480 control: % % on a second person -> % (expected uq_leg_id_map_type_value)', held.id_type, held.id_value, got;
  END IF;

  -- A made-up session id, in both session tables.
  got := NULL;
  BEGIN
    INSERT INTO essentials.legiscan_dataset_state (legiscan_session_id, jurisdiction, dataset_hash, bridge_count, bills)
    VALUES (900001, 'ca0480-control', 'x', 0, 0);
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'legiscan_dataset_state_session_not_made_up' THEN
    RAISE EXCEPTION 'CA_0480 control: dataset_state session 900001 -> %; accepted a made-up id', got;
  END IF;

  got := NULL;
  BEGIN
    INSERT INTO essentials.legislative_sessions (jurisdiction, name, external_id, source)
    VALUES ('ca0480-control', 'control', '900001', 'legiscan');
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'legislative_sessions_external_id_shape' THEN
    RAISE EXCEPTION 'CA_0480 control: legiscan session 900001 -> %; accepted a made-up id', got;
  END IF;

  got := NULL;
  BEGIN
    INSERT INTO essentials.legislative_sessions (jurisdiction, name, external_id, source)
    VALUES ('ca0480-control', 'control', '899999', 'legiscan');
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation OR unique_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'accepted' THEN
    RAISE EXCEPTION 'CA_0480 control: real-shaped legiscan session 899999 refused by %', got;
  END IF;

  -- A made-up bill id and roll-call id.
  got := NULL;
  BEGIN
    INSERT INTO essentials.legislative_bills (session_id, external_id, jurisdiction, number, title, source)
    VALUES (ses, 'legiscan-90000001', 'ca0480-control', 'HB 1', 'control', 'legiscan');
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'legislative_bills_legiscan_not_made_up' THEN
    RAISE EXCEPTION 'CA_0480 control: legiscan bill 90000001 -> %; accepted a made-up id', got;
  END IF;

  got := NULL;
  BEGIN
    INSERT INTO essentials.legislative_votes (politician_id, bill_id, session_id, external_vote_id, position, source)
    VALUES (pol, bil, ses, 'legiscan-90000001', 'Yea', 'legiscan');
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'legislative_votes_legiscan_not_made_up' THEN
    RAISE EXCEPTION 'CA_0480 control: legiscan roll call 90000001 -> %; accepted a made-up id', got;
  END IF;

  got := NULL;
  BEGIN
    INSERT INTO essentials.legislative_votes (politician_id, bill_id, session_id, external_vote_id, position, source)
    VALUES (pol, bil, ses, 'legiscan-89999999', 'Yea', 'legiscan');
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'accepted';
  EXCEPTION WHEN check_violation OR unique_violation THEN GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
            WHEN raise_exception THEN got := 'accepted';
  END;
  IF got IS DISTINCT FROM 'accepted' THEN
    RAISE EXCEPTION 'CA_0480 control: real-shaped legiscan roll call 89999999 refused by %', got;
  END IF;

  -- Nothing the control tried may survive.
  SELECT count(*) INTO n FROM essentials.legislative_politician_id_map WHERE source = 'CA_0480 control';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0480 gate: % control row(s) left in the id map', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_sessions WHERE jurisdiction = 'ca0480-control';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0480 gate: % control session row(s) left', n; END IF;

  RAISE NOTICE 'CA_0480 gate: 5 constraints present; made-up person/session/bill/roll-call ids and a shared id refused; real-shaped ids accepted';
END $$;

COMMIT;
