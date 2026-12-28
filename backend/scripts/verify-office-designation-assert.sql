-- verify-office-designation-assert.sql: proves migration 1965's assert and review functions.
--
-- Run as `postgres` over the Supabase MCP, NOT through `npm run db:ro` (read-only). It is ONE statement that
-- always ends in RAISE EXCEPTION, so nothing it writes can survive. The results are in the error text: every value
-- must be `true`. An error that does not start with RESULTS is a failure.
DO $verify$
DECLARE
  gov uuid := '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';  -- Culver City
  o1  uuid := '9a803b4b-e5ef-4491-9472-46276e137a2b';  -- two plain Council Member seats
  o2  uuid := '16de8901-993a-4b2b-bbfa-8eaaf7b6ab0e';
  r   jsonb := '{}';
  m   text;
  got text;
  c   jsonb;
  w   jsonb;
  -- rows: [seat, designation, from, to, holdover], offsets in days from today.
  -- want: seat:designation:days since it lapsed:holdover, for each row the review lists.
  cases jsonb := $j$[
    {"k":"review_lists_a_lapsed_designation","rows":[[1,"Mayor",-300,-1,false]],"want":"1:Mayor:1:false"},
    {"k":"review_ignores_an_open_window","rows":[[1,"Mayor",-300,0,false]],"want":""},
    {"k":"review_is_empty_when_the_successor_sits_in_another_seat","rows":[[1,"Mayor",-300,-1,false],[2,"Mayor",0,300,false]],"want":""},
    {"k":"review_is_empty_when_the_same_seat_is_chosen_again","rows":[[1,"Mayor",-300,-1,false],[1,"Mayor",0,300,false]],"want":""},
    {"k":"review_is_empty_when_the_successor_row_is_written_ahead","rows":[[1,"Mayor",-300,-1,false],[2,"Mayor",3,300,false]],"want":""},
    {"k":"review_lists_the_vice_mayor_left_unfilled_by_a_promotion","rows":[[1,"Vice Mayor",-300,-1,false],[1,"Mayor",0,300,false]],"want":"1:Vice Mayor:1:false"},
    {"k":"review_lists_only_the_newest_of_several_lapses","rows":[[1,"Mayor",-700,-301,false],[2,"Mayor",-300,-5,false]],"want":"2:Mayor:5:false"},
    {"k":"review_lists_a_holdover_past_its_projected_date","rows":[[1,"Mayor",-300,-7,true]],"want":"1:Mayor:7:true"}
  ]$j$;
BEGIN
  FOR c IN SELECT * FROM jsonb_array_elements(cases) LOOP
    DELETE FROM essentials.office_designations;
    FOR w IN SELECT * FROM jsonb_array_elements(c->'rows') LOOP
      INSERT INTO essentials.office_designations
        (office_id, government_id, designation, base_title, effective_from, expires_after, holdover, expiry_basis, source)
      VALUES (CASE (w->>0)::int WHEN 1 THEN o1 ELSE o2 END, gov, w->>1, 'Council Member',
              CURRENT_DATE + (w->>2)::int, CURRENT_DATE + (w->>3)::int, (w->>4)::boolean, 'projected', 'test');
    END LOOP;
    SELECT coalesce(string_agg(format('%s:%s:%s:%s', CASE office_id WHEN o1 THEN 1 ELSE 2 END, designation,
                                      CURRENT_DATE - expired_on, CASE WHEN holdover THEN 'true' ELSE 'false' END), ','), '')
      INTO got FROM essentials.review_office_designations();
    r := r || jsonb_build_object(c->>'k', CASE WHEN got = c->>'want' THEN 'true' ELSE 'GOT ' || got END);
  END LOOP;
  -- The last case leaves one lapsed holdover in place, so the review is NOT empty for the asserts below.

  DELETE FROM essentials.office_designation_sweeps;
  BEGIN PERFORM essentials.assert_last_office_designation_sweep_ok(); m := 'no error';
  EXCEPTION WHEN raise_exception THEN m := SQLERRM; END;
  r := r || jsonb_build_object('assert_raises_when_no_run_recorded', m LIKE '%INCONCLUSIVE, not a pass%');

  INSERT INTO essentials.office_designation_sweeps (ran_at, ok) VALUES (now() - interval '40 hours', true);
  BEGIN PERFORM essentials.assert_last_office_designation_sweep_ok(); m := 'no error';
  EXCEPTION WHEN raise_exception THEN m := SQLERRM; END;
  r := r || jsonb_build_object('assert_raises_when_newest_run_is_stale', m LIKE '%over 36 hours old%');

  INSERT INTO essentials.office_designation_sweeps (ran_at, ok, conflicts, detail) VALUES (now(), false, 1, 'seat X is odd');
  BEGIN PERFORM essentials.assert_last_office_designation_sweep_ok(); m := 'no error';
  EXCEPTION WHEN raise_exception THEN m := SQLERRM; END;
  r := r || jsonb_build_object('assert_raises_when_last_run_had_conflicts', m LIKE '%NOT OK%seat X is odd%');

  UPDATE essentials.offices SET title = 'Council Member' WHERE id IN (o1, o2);
  PERFORM essentials.sweep_office_designations();
  BEGIN PERFORM essentials.assert_last_office_designation_sweep_ok(); m := 'no error';
  EXCEPTION WHEN raise_exception THEN m := SQLERRM; END;
  r := r || jsonb_build_object('assert_passes_after_a_clean_sweep_while_review_is_owed',
    m = 'no error' AND EXISTS (SELECT 1 FROM essentials.review_office_designations()));

  RAISE EXCEPTION 'RESULTS %', r;
END $verify$;
