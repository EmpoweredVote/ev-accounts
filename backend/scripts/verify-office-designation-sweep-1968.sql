-- verify-office-designation-sweep-1968.sql: proves essentials.sweep_office_designations() as of migration 1968.
-- Replaces verify-office-designation-sweep.sql (1964): its 18 cases, then the manual-edit cases.
--
-- Run as `postgres` over the Supabase MCP, NOT through `npm run db:ro`. ONE statement that always ends in RAISE
-- EXCEPTION, so nothing survives. `failed` must be {} and `passed` must be 33.
--
-- Single-sweep cases: [name, title 1, rows, want]; want = applied/expired/unchanged/conflicts|title 1|title 2.
--   row = [seat, holder, designation, from, to, holdover], days from today. Titles are shortened: P = Council Member,
--   M = Council Member (Mayor), V = Council Member (Vice Mayor).
DO $verify$
DECLARE
  gov uuid := '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';
  o   uuid[] := ARRAY['9a803b4b-e5ef-4491-9472-46276e137a2b', '16de8901-993a-4b2b-bbfa-8eaaf7b6ab0e']::uuid[];
  p   uuid[] := ARRAY['1bb7df04-db6e-447f-b358-3f12526eb32e', '9cacca58-d29a-42ef-92a1-027af917fcf7']::uuid[];
  t   jsonb := '{"P":"Council Member","M":"Council Member (Mayor)","V":"Council Member (Vice Mayor)","X":"Councilor, Ward 9"}';
  cases jsonb := $j$[
    ["no_change_still_logs","M",[[1,1,"Mayor",-10,10,false]],"0/0/1/0|M|P"],
    ["no_rows_still_logs","P",[],"0/0/0/0|P|P"],
    ["expires_closed","M",[[1,1,"Mayor",-10,-1,false]],"0/1/0/0|P|P"],
    ["applies_open","P",[[1,1,"Mayor",0,10,false]],"1/0/0/0|M|P"],
    ["last_day_shown","M",[[1,1,"Mayor",-10,0,false]],"0/0/1/0|M|P"],
    ["handover","V",[[1,1,"Vice Mayor",-10,-1,false],[1,1,"Mayor",0,10,false]],"1/1/0/0|M|P"],
    ["steady_with_history","M",[[1,1,"Vice Mayor",-10,-1,false],[1,1,"Mayor",0,10,false]],"0/0/1/0|M|P"],
    ["same_designation_twice","M",[[1,1,"Mayor",-10,-1,false],[1,1,"Mayor",0,10,false]],"0/0/1/0|M|P"],
    ["refuses_unexplained","X",[[1,1,"Mayor",-10,10,false]],"0/0/0/1|X|P"],
    ["conflict_does_not_stop_others","X",[[1,1,"Mayor",-10,10,false],[2,2,"Vice Mayor",-10,10,false]],"1/0/0/1|X|V"],
    ["ignores_future","P",[[1,1,"Mayor",1,10,false]],"0/0/1/0|P|P"],
    ["withdraws_not_begun","M",[[1,1,"Mayor",1,10,false]],"0/1/0/0|P|P"],
    ["holdover_survives","M",[[1,1,"Mayor",-300,-90,true]],"0/0/1/0|M|P"],
    ["holdover_past_grace","M",[[1,1,"Mayor",-300,-91,true]],"0/1/0/0|P|P"],
    ["holdover_successor_other_seat","M",[[1,1,"Mayor",-300,-1,true],[2,2,"Mayor",0,10,false]],"1/1/0/0|P|M"],
    ["holdover_new_designation","M",[[1,1,"Mayor",-300,-1,true],[1,1,"Vice Mayor",0,10,false]],"1/1/0/0|V|P"],
    ["changed_hands","M",[[1,2,"Mayor",-10,10,false]],"0/1/0/1|P|P"],
    ["departed_past_row_ok","P",[[1,2,"Mayor",-10,-1,false]],"0/0/1/0|P|P"]
  ]$j$;
  c jsonb; w jsonb; s essentials.office_designation_sweeps; before bigint; got text; con text;
  r jsonb := '{}'; k text; passed int; failed jsonb;
BEGIN
  FOR c IN SELECT * FROM jsonb_array_elements(cases) LOOP
    DELETE FROM essentials.office_designations;
    UPDATE essentials.offices SET title = t->>(c->>1) WHERE id = o[1];
    UPDATE essentials.offices SET title = t->>'P' WHERE id = o[2];
    FOR w IN SELECT * FROM jsonb_array_elements(c->2) LOOP
      INSERT INTO essentials.office_designations
        (office_id, government_id, politician_id, designation, base_title, effective_from, expires_after, holdover, expiry_basis, source)
      VALUES (o[(w->>0)::int], gov, p[(w->>1)::int], w->>2, 'Council Member',
              CURRENT_DATE + (w->>3)::int, CURRENT_DATE + (w->>4)::int, (w->>5)::boolean, 'projected', 'test');
    END LOOP;
    SELECT count(*) INTO before FROM essentials.office_designation_sweeps;
    s := essentials.sweep_office_designations();
    got := format('%s/%s/%s/%s|%s|%s', s.applied, s.expired, s.unchanged, s.conflicts,
      (SELECT e.key FROM jsonb_each_text(t) e JOIN essentials.offices x ON x.title = e.value WHERE x.id = o[1]),
      (SELECT e.key FROM jsonb_each_text(t) e JOIN essentials.offices x ON x.title = e.value WHERE x.id = o[2]));
    r := r || jsonb_build_object(c->>0, got = c->>3 AND s.ok = (s.conflicts = 0)
      AND (SELECT count(*) FROM essentials.office_designation_sweeps) = before + 1
      AND (s.conflicts = 0 OR s.detail LIKE '%' || o[1] || '%')
      AND (s.applied + s.expired = 0 OR s.detail LIKE '%changed: % -> %'));
  END LOOP;

  -- Manual edits. One seat, one open Mayor row, already shown by a sweep.
  DELETE FROM essentials.office_designations;
  UPDATE essentials.offices SET title = t->>'M' WHERE id = o[1];
  INSERT INTO essentials.office_designations (office_id, government_id, politician_id, designation, base_title, effective_from, expires_after, expiry_basis, source)
  VALUES (o[1], gov, p[1], 'Mayor', 'Council Member', CURRENT_DATE - 10, CURRENT_DATE + 10, 'projected', 'test');
  PERFORM essentials.sweep_office_designations();

  UPDATE essentials.offices SET title = t->>'P' WHERE id = o[1];
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('plain_edit_is_kept_and_flagged', s.applied = 0 AND s.conflicts = 1 AND s.detail LIKE '%changed by hand%'
    AND (SELECT title FROM essentials.offices WHERE id = o[1]) = t->>'P');
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('plain_edit_is_flagged_again_next_night', s.applied = 0 AND s.conflicts = 1);

  UPDATE essentials.office_designations SET title_state = NULL;
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('clearing_title_state_refuses_the_edit', s.applied = 1 AND s.ok);

  UPDATE essentials.offices SET title = t->>'P' WHERE id = o[1];
  UPDATE essentials.office_designations SET expires_after = CURRENT_DATE - 1;
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('ending_the_row_accepts_the_edit', s.unchanged = 1 AND s.ok);

  -- The sweep's own withdrawal is not mistaken for an edit when the window is extended.
  UPDATE essentials.office_designations SET title_state = 'shown';
  UPDATE essentials.offices SET title = t->>'M' WHERE id = o[1];
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('lapse_withdraws', s.expired = 1 AND s.ok);
  UPDATE essentials.office_designations SET expires_after = CURRENT_DATE + 5;
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('extended_window_reapplies', s.applied = 1 AND s.ok);

  -- A designation written by hand after the lapse is kept; a row for it settles the conflict.
  UPDATE essentials.office_designations SET expires_after = CURRENT_DATE - 1;
  PERFORM essentials.sweep_office_designations();
  UPDATE essentials.offices SET title = t->>'M' WHERE id = o[1];
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('designation_written_after_lapse_is_kept_and_flagged', s.expired = 0 AND s.conflicts = 1
    AND (SELECT title FROM essentials.offices WHERE id = o[1]) = t->>'M');
  INSERT INTO essentials.office_designations (office_id, government_id, politician_id, designation, base_title, effective_from, expires_after, expiry_basis, source)
  VALUES (o[1], gov, p[1], 'Mayor', 'Council Member', CURRENT_DATE, CURRENT_DATE + 10, 'projected', 'test');
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('a_row_for_it_settles_the_conflict', s.unchanged = 1 AND s.ok);
  -- Second lapse of the same designation: the older, withdrawn row must not make it look like an edit.
  DELETE FROM essentials.office_designations WHERE title_state = 'withdrawn';
  UPDATE essentials.office_designations SET effective_from = CURRENT_DATE - 5, expires_after = CURRENT_DATE - 1;
  INSERT INTO essentials.office_designations (office_id, government_id, designation, base_title, effective_from, expires_after, expiry_basis, source, title_state)
  VALUES (o[1], gov, 'Mayor', 'Council Member', CURRENT_DATE - 20, CURRENT_DATE - 6, 'projected', 'test', 'withdrawn');
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('second_lapse_of_a_designation_withdraws', s.expired = 1 AND s.ok);

  -- A seat whose holder left, then is corrected: withdrawn, flagged nightly, then shown again.
  DELETE FROM essentials.office_designations;
  UPDATE essentials.offices SET title = t->>'M' WHERE id = o[1];
  INSERT INTO essentials.office_designations (office_id, government_id, politician_id, designation, base_title, effective_from, expires_after, expiry_basis, source)
  VALUES (o[1], gov, p[2], 'Mayor', 'Council Member', CURRENT_DATE - 10, CURRENT_DATE + 10, 'projected', 'test');
  PERFORM essentials.sweep_office_designations();
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('changed_hands_still_flagged_next_night', s.conflicts = 1 AND s.expired = 0);
  UPDATE essentials.office_designations SET politician_id = p[1];
  s := essentials.sweep_office_designations();
  r := r || jsonb_build_object('corrected_holder_is_shown_again', s.applied = 1 AND s.ok);

  -- Values the table must refuse.
  FOR k, got, con IN VALUES
    ('rejects_infinite_end',  'UPDATE essentials.office_designations SET expires_after = ''infinity''',   'office_designations_finite_ck'),
    ('rejects_infinite_start','UPDATE essentials.office_designations SET effective_from = ''-infinity''', 'office_designations_finite_ck'),
    ('rejects_blank_designation', 'UPDATE essentials.office_designations SET designation = '' ''',        'office_designations_not_blank_ck'),
    ('rejects_blank_base_title',  'UPDATE essentials.office_designations SET base_title = ''''',          'office_designations_not_blank_ck')
  LOOP
    DECLARE hit text := '';
    BEGIN
      EXECUTE got;
    EXCEPTION WHEN check_violation THEN
      GET STACKED DIAGNOSTICS hit = CONSTRAINT_NAME;
      r := r || jsonb_build_object(k, hit = con);
      CONTINUE;
    END;
    r := r || jsonb_build_object(k, false);
  END LOOP;

  SELECT count(*) FILTER (WHERE value = 'true'), coalesce(jsonb_object_agg(key, value) FILTER (WHERE value <> 'true'), '{}')
    INTO passed, failed FROM jsonb_each(r);
  RAISE EXCEPTION 'RESULTS passed=% failed=%', passed, failed;
END $verify$;
