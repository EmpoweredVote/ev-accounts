-- verify-office-designation-sweep.sql: proves migration 1964's essentials.sweep_office_designations().
--
-- Run as `postgres` over the Supabase MCP, NOT through `npm run db:ro` (read-only). It is ONE statement that
-- always ends in RAISE EXCEPTION, so nothing it writes can survive. The results are in the error text: `failed`
-- must be {} and `passed` must be 18. An error that does not start with RESULTS is a failure.
--
-- Each case empties office_designations, sets two seats' titles, writes rows (offsets are days from today), sweeps
-- once, and compares applied/expired/unchanged/conflicts and both titles. Every case also requires exactly ONE new
-- log row, with ok = (conflicts = 0).
DO $verify$
DECLARE
  gov uuid := '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';                  -- Culver City
  o   uuid[] := ARRAY['9a803b4b-e5ef-4491-9472-46276e137a2b', '16de8901-993a-4b2b-bbfa-8eaaf7b6ab0e']::uuid[];
  p   uuid[] := ARRAY['1bb7df04-db6e-447f-b358-3f12526eb32e', '9cacca58-d29a-42ef-92a1-027af917fcf7']::uuid[]; -- their holders
  -- rows: [seat, holder, designation, from, to, holdover]   want: applied/expired/unchanged/conflicts|title 1|title 2
  cases jsonb := $j$[
    {"k":"logs_a_run_when_nothing_changes","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",-10,10,false]],"want":"0/0/1/0|Council Member (Mayor)|Council Member"},
    {"k":"logs_a_run_with_no_rows_at_all","rows":[],"want":"0/0/0/0|Council Member|Council Member"},
    {"k":"expires_a_closed_window","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",-10,-1,false]],"want":"0/1/0/0|Council Member|Council Member"},
    {"k":"applies_an_open_window","rows":[[1,1,"Mayor",0,10,false]],"want":"1/0/0/0|Council Member (Mayor)|Council Member"},
    {"k":"last_day_is_still_shown","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",-10,0,false]],"want":"0/0/1/0|Council Member (Mayor)|Council Member"},
    {"k":"handover_without_conflict","t1":"Council Member (Vice Mayor)","rows":[[1,1,"Vice Mayor",-10,-1,false],[1,1,"Mayor",0,10,false]],"want":"1/1/0/0|Council Member (Mayor)|Council Member"},
    {"k":"steady_state_with_history_writes_nothing","t1":"Council Member (Mayor)","rows":[[1,1,"Vice Mayor",-10,-1,false],[1,1,"Mayor",0,10,false]],"want":"0/0/1/0|Council Member (Mayor)|Council Member"},
    {"k":"same_designation_twice_running_writes_nothing","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",-10,-1,false],[1,1,"Mayor",0,10,false]],"want":"0/0/1/0|Council Member (Mayor)|Council Member"},
    {"k":"refuses_an_unexplained_title","t1":"Councilor, Ward 9","rows":[[1,1,"Mayor",-10,10,false]],"want":"0/0/0/1|Councilor, Ward 9|Council Member"},
    {"k":"one_conflict_does_not_stop_the_others","t1":"Councilor, Ward 9","rows":[[1,1,"Mayor",-10,10,false],[2,2,"Vice Mayor",-10,10,false]],"want":"1/0/0/1|Councilor, Ward 9|Council Member (Vice Mayor)"},
    {"k":"ignores_a_future_window","rows":[[1,1,"Mayor",1,10,false]],"want":"0/0/1/0|Council Member|Council Member"},
    {"k":"withdraws_a_title_whose_window_has_not_begun","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",1,10,false]],"want":"0/1/0/0|Council Member|Council Member"},
    {"k":"holdover_survives_its_projected_date","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",-300,-90,true]],"want":"0/0/1/0|Council Member (Mayor)|Council Member"},
    {"k":"holdover_expires_past_the_grace_limit","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",-300,-91,true]],"want":"0/1/0/0|Council Member|Council Member"},
    {"k":"holdover_ends_when_a_successor_takes_it_in_another_seat","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",-300,-1,true],[2,2,"Mayor",0,10,false]],"want":"1/1/0/0|Council Member|Council Member (Mayor)"},
    {"k":"holdover_ends_when_its_seat_gets_a_new_designation","t1":"Council Member (Mayor)","rows":[[1,1,"Mayor",-300,-1,true],[1,1,"Vice Mayor",0,10,false]],"want":"1/1/0/0|Council Member (Vice Mayor)|Council Member"},
    {"k":"flags_and_withdraws_when_the_seat_changed_hands","t1":"Council Member (Mayor)","rows":[[1,2,"Mayor",-10,10,false]],"want":"0/1/0/1|Council Member|Council Member"},
    {"k":"a_past_row_for_a_departed_member_is_not_a_conflict","rows":[[1,2,"Mayor",-10,-1,false]],"want":"0/0/1/0|Council Member|Council Member"}
  ]$j$;
  c      jsonb;
  w      jsonb;
  s      essentials.office_designation_sweeps;
  before bigint;
  got    text;
  passed int := 0;
  failed jsonb := '{}';
BEGIN
  FOR c IN SELECT * FROM jsonb_array_elements(cases) LOOP
    DELETE FROM essentials.office_designations;
    UPDATE essentials.offices SET title = coalesce(c->>'t1', 'Council Member') WHERE id = o[1];
    UPDATE essentials.offices SET title = 'Council Member' WHERE id = o[2];
    FOR w IN SELECT * FROM jsonb_array_elements(c->'rows') LOOP
      INSERT INTO essentials.office_designations
        (office_id, government_id, politician_id, designation, base_title, effective_from, expires_after, holdover, expiry_basis, source)
      VALUES (o[(w->>0)::int], gov, p[(w->>1)::int], w->>2, 'Council Member',
              CURRENT_DATE + (w->>3)::int, CURRENT_DATE + (w->>4)::int, (w->>5)::boolean, 'projected', 'test');
    END LOOP;
    SELECT count(*) INTO before FROM essentials.office_designation_sweeps;

    s := essentials.sweep_office_designations();

    SELECT format('%s/%s/%s/%s|%s|%s', s.applied, s.expired, s.unchanged, s.conflicts,
                  (SELECT title FROM essentials.offices WHERE id = o[1]), (SELECT title FROM essentials.offices WHERE id = o[2]))
      INTO got;
    IF (SELECT count(*) FROM essentials.office_designation_sweeps) <> before + 1 THEN got := got || ' NOT ONE LOG ROW'; END IF;
    IF s.ok IS DISTINCT FROM (s.conflicts = 0) THEN got := got || ' BAD ok'; END IF;
    IF s.conflicts > 0 AND position(o[1]::text IN coalesce(s.detail, '')) = 0 THEN got := got || ' OFFICE NOT NAMED'; END IF;
    IF got = c->>'want' THEN passed := passed + 1;
    ELSE failed := failed || jsonb_build_object(c->>'k', got); END IF;
  END LOOP;
  RAISE EXCEPTION 'RESULTS passed=% failed=%', passed, failed;
END $verify$;
