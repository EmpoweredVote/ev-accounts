-- verify-office-designations-schema.sql: proves the constraints of migration 1963 reject what they must.
--
-- Run as `postgres` over the Supabase MCP, NOT through `npm run db:ro` (that is read-only and refuses writes).
-- It is ONE statement that always ends in RAISE EXCEPTION, so nothing it writes can survive. The results are in
-- the error text: every value must be `true`. An error that does not start with RESULTS is a failure.
DO $verify$
DECLARE
  gov   uuid := '1c63e980-8558-40e4-ba2e-a68e8a30ed6c';  -- Culver City
  other uuid := (SELECT id FROM essentials.governments WHERE id <> '1c63e980-8558-40e4-ba2e-a68e8a30ed6c' LIMIT 1);
  o1    uuid := '9a803b4b-e5ef-4491-9472-46276e137a2b';  -- three plain Council Member seats
  o2    uuid := '16de8901-993a-4b2b-bbfa-8eaaf7b6ab0e';
  o3    uuid := 'c4c7cc9e-5a01-48a6-a713-b3dd800a35cf';
  r     jsonb := '{}';
  c     text;
  k     text;
  q     text;
  ins   text := 'INSERT INTO essentials.office_designations
                   (office_id, government_id, designation, base_title, effective_from, expires_after, expiry_basis, source) VALUES ';
  cases text[][] := ARRAY[
    ['rejects_paren_in_base_title',  'office_designations_no_parens_ck',
     format('(%L,%L,''T1'',''Council Member (At-Large 9)'',''2031-01-01'',''2031-12-31'',''projected'',''t'')', o1, gov)],
    ['rejects_paren_in_designation', 'office_designations_no_parens_ck',
     format('(%L,%L,''T1 (x)'',''Council Member'',''2031-01-01'',''2031-12-31'',''projected'',''t'')', o1, gov)],
    ['rejects_backwards_window',     'office_designations_window_ck',
     format('(%L,%L,''T1'',''Council Member'',''2031-12-31'',''2031-01-01'',''projected'',''t'')', o1, gov)],
    ['rejects_unknown_basis',        'office_designations_expiry_basis_ck',
     format('(%L,%L,''T1'',''Council Member'',''2031-01-01'',''2031-12-31'',''guessed'',''t'')', o1, gov)],
    ['rejects_office_overlap',       'office_designations_no_overlap',
     format('(%1$L,%2$L,''T1'',''Council Member'',''2031-01-01'',''2031-12-31'',''projected'',''t''),
             (%1$L,%2$L,''T2'',''Council Member'',''2031-12-31'',''2032-12-31'',''projected'',''t'')', o1, gov)],
    ['rejects_two_in_one_government', 'office_designations_one_per_govt',
     format('(%1$L,%3$L,''T1'',''Council Member'',''2031-01-01'',''2031-12-31'',''projected'',''t''),
             (%2$L,%3$L,''T1'',''Council Member'',''2031-06-01'',''2032-12-31'',''projected'',''t'')', o1, o2, gov)],
    ['rejects_wrong_government',     'office_designations_govt_matches_office',
     format('(%L,%L,''T1'',''Council Member'',''2031-01-01'',''2031-12-31'',''projected'',''t'')', o1, other)],
    ['accepts_abutting_handover',    '',
     format('(%1$L,%2$L,''T1'',''Council Member'',''2031-01-01'',''2031-12-12'',''projected'',''t''),
             (%1$L,%2$L,''T2'',''Council Member'',''2031-12-13'',''2032-12-12'',''projected'',''t'')', o3, gov)]
  ];
BEGIN
  FOR i IN 1 .. array_length(cases, 1) LOOP
    k := cases[i][1];
    q := ins || cases[i][3];
    c := '';
    BEGIN
      EXECUTE q;
    EXCEPTION WHEN check_violation OR exclusion_violation OR raise_exception THEN
      GET STACKED DIAGNOSTICS c = CONSTRAINT_NAME;
    END;
    r := r || jsonb_build_object(k, CASE WHEN c = cases[i][2] THEN 'true' ELSE 'GOT ' || quote_literal(c) END);
  END LOOP;

  -- An UPDATE must not be able to move the row to a lying government either.
  c := '';
  BEGIN
    UPDATE essentials.office_designations SET government_id = other WHERE office_id = o3;
  EXCEPTION WHEN raise_exception OR check_violation THEN
    GET STACKED DIAGNOSTICS c = CONSTRAINT_NAME;
  END;
  r := r || jsonb_build_object('update_rejects_wrong_government', c = 'office_designations_govt_matches_office');

  r := r || jsonb_build_object(
    'rls_on_both', (SELECT bool_and(relrowsecurity) FROM pg_class
                     WHERE oid IN ('essentials.office_designations'::regclass, 'essentials.office_designation_sweeps'::regclass)),
    'anon_cannot_write', NOT has_table_privilege('anon', 'essentials.office_designations', 'INSERT,UPDATE,DELETE')
                     AND NOT has_table_privilege('anon', 'essentials.office_designation_sweeps', 'INSERT,UPDATE,DELETE'),
    'ev_api_can_read_sweeps', has_table_privilege('ev_api', 'essentials.office_designation_sweeps', 'SELECT'));

  RAISE EXCEPTION 'RESULTS %', r;
END $verify$;
