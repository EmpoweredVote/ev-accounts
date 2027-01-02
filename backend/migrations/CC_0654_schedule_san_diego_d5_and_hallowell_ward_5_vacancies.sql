-- CC_0654 — schedule, through pg_cron, two council vacancies: San Diego CA District 5 (2027-01-03) and Hallowell ME Ward 5 (2027-01-04).
--
-- WHY. Each member starts a new office on that day, and that term is already on file. The council term has no end date, so the member would
--   show in both seats. Each job ends the council term the day before and flags the seat, together, with essentials.vacate_office: a closed
--   term with no flag makes a seat disappear from address search (CC_0590). Same pattern as CC_0630 and CC_0653.
--
--   job                           first run (UTC)        retries to   act
--   dated-act-cc-0654-san-diego   2027-01-03 00:45       January 12   Marni von Wilpert (now U.S. House CA-48) leaves District 5
--   dated-act-cc-0654-hallowell   2027-01-04 00:50       January 12   Lauren McPherson (now Mayor) leaves Ward 5
--
--   One job each, so a refusal of one does not stop the other. Each is one transaction: a refusal writes nothing and keeps the job. It refuses
--   if the person does not hold both seats that day. It removes itself when it succeeds. It cannot see who took the oath.
--
-- SOURCES, read 2027-01-01:
--   San Diego: ordinances O-22172 and O-22173 (docs.sandiego.gov/council_reso_ordinance/rao2026/) say the resignation is "effective January 2,
--     2027"; KPBS (2026-12-16) says January 3. The first empty day written is January 3, the day the House term starts. No appointment: a special
--     election on 2027-03-30, run-off 2027-06-22. ▶ THEN: seat the winner on the day of the oath and clear the flag.
--   Hallowell: City Charter (2017), The City Council: section 6, the Mayor-elect is sworn at the meeting "on the first business day in January"
--     (Monday 2027-01-04); section 2(g), no member "shall serve concurrently in more than one elective municipal office"; section 3(a), the Mayor
--     appoints and the Council ratifies. No notice of an appointee was found. ▶ THEN: read the January minutes for the appointee.
-- how_ended 'resigned' is the nearest allowed value for leaving mid-term for another office.
--
-- OLD VALUES the jobs overwrite (read 2027-01-01): both offices is_vacant false, vacant_since NULL; both terms term_end NULL, how_ended NULL.
--   San Diego D5 office 5aeb7f35-5db2-4589-9044-c6d8f0a656c4, term ff200b79-f243-4747-9ddc-5cd1baf02116 (from 2020-12-01).
--   Hallowell W5 office ddd23701-3366-4188-8ecb-6a567911956d, term 3fb5a45f-7d7b-42eb-98ab-dd1c36ebe47f (from 2025-01-02).
-- CHECK after each date: SELECT jobname FROM cron.job WHERE jobname LIKE 'dated-act-cc-0654-%'; a finished act is gone.
-- ROLLBACK: SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname LIKE 'dated-act-cc-0654-%'; once run, put the values above back and
--   cut the source at ' | vacated: '.
--
-- @incumbency-decision: no-effect — writes no term_start, and no race is linked to either office
-- @profile-decision: no-newcomer — seats nobody

BEGIN;

DO $p$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-03' THEN RAISE EXCEPTION 'CC_0654 P1: today is %; vacate what is due by hand', CURRENT_DATE; END IF;
  SELECT count(*) INTO n FROM cron.job WHERE jobname LIKE 'dated-act-cc-0654%';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0654 P2: % job(s) already exist', n; END IF;
  IF current_setting('cron.use_background_workers') <> 'off' OR current_setting('cron.timezone') <> 'GMT' THEN
    RAISE EXCEPTION 'CC_0654 P3: pg_cron settings changed; re-check that a command is one transaction and times are UTC';
  END IF;
  SELECT count(*) INTO n FROM (VALUES
      ('ff200b79-f243-4747-9ddc-5cd1baf02116'::uuid, '5aeb7f35-5db2-4589-9044-c6d8f0a656c4'::uuid, 'c3f1fad4-46cd-4f2f-8723-d7a3f99dca65'::uuid, '63e94b67-caf2-48ca-894b-c9fe73ce04ba'::uuid, 'c0f5cf4c-00f6-4d7b-b854-99497367ac1f'::uuid, DATE '2027-01-03'),
      ('3fb5a45f-7d7b-42eb-98ab-dd1c36ebe47f'::uuid, 'ddd23701-3366-4188-8ecb-6a567911956d'::uuid, 'a23e48be-57d2-474b-8954-69101aebf7f0'::uuid, 'a603f885-bc57-4964-b00e-ddd71e3a4d6c'::uuid, '3d83d96c-156d-45da-8dce-a525367fa049'::uuid, DATE '2027-01-04')
    ) AS v(old_term, old_seat, person, new_term, new_seat, starts)
    JOIN essentials.office_terms t ON t.id = v.old_term AND t.office_id = v.old_seat AND t.politician_id = v.person AND t.term_end IS NULL AND t.how_ended IS NULL
    JOIN essentials.offices o ON o.id = v.old_seat AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.office_terms c ON c.id = v.new_term AND c.office_id = v.new_seat AND c.politician_id = v.person AND c.term_start = v.starts AND c.term_end IS NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0654 P4: % of 2 departures are as read on 2027-01-01', n; END IF;
END $p$;

SELECT cron.schedule('dated-act-cc-0654-san-diego', '45 0 3-12 1 *', $job$
DO $body$
DECLARE
  n int;
  old_seat constant uuid := '5aeb7f35-5db2-4589-9044-c6d8f0a656c4';
  old_term constant uuid := 'ff200b79-f243-4747-9ddc-5cd1baf02116';
  new_seat constant uuid := 'c0f5cf4c-00f6-4d7b-b854-99497367ac1f';
  person constant uuid := 'c3f1fad4-46cd-4f2f-8723-d7a3f99dca65';
  flagged_before int;
  flagged_after int;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-03' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0654-san-diego: today is %, outside its window from 2027-01-03 to 2027-01-31', CURRENT_DATE;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE politician_id = person AND office_id IN (old_seat, new_seat);
  IF n <> 2 THEN RAISE EXCEPTION 'dated-act-cc-0654-san-diego: von Wilpert holds % of the 2 seats today', n; END IF;
  SELECT count(*) INTO flagged_before FROM essentials.offices WHERE is_vacant;

  PERFORM essentials.vacate_office(old_seat, DATE '2027-01-03',
    'resigned to enter Congress, docs.sandiego.gov/council_reso_ordinance/rao2026/O-22172.pdf. CC_0654',
    'resigned');

  SELECT count(*) INTO n FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = DATE '2027-01-03'
    LEFT JOIN essentials.office_current_holder h ON h.office_id = old_seat
    JOIN essentials.office_current_holder c ON c.office_id = new_seat AND c.politician_id = person
   WHERE t.id = old_term AND t.office_id = old_seat AND t.term_end = DATE '2027-01-02' AND t.how_ended = 'resigned' AND h.politician_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'dated-act-cc-0654-san-diego: the old seat is not empty and flagged, or von Wilpert does not hold the new one'; END IF;
  SELECT count(*) INTO flagged_after FROM essentials.offices WHERE is_vacant;
  IF flagged_after <> flagged_before + 1 THEN
    RAISE EXCEPTION 'dated-act-cc-0654-san-diego: flagged offices went % -> %, expected a rise of 1', flagged_before, flagged_after;
  END IF;
  RAISE NOTICE 'dated-act-cc-0654-san-diego OK: seat vacant from 2027-01-03';
END $body$;
SELECT cron.unschedule('dated-act-cc-0654-san-diego');
$job$);

SELECT cron.schedule('dated-act-cc-0654-hallowell', '50 0 4-12 1 *', $job$
DO $body$
DECLARE
  n int;
  old_seat constant uuid := 'ddd23701-3366-4188-8ecb-6a567911956d';
  old_term constant uuid := '3fb5a45f-7d7b-42eb-98ab-dd1c36ebe47f';
  new_seat constant uuid := '3d83d96c-156d-45da-8dce-a525367fa049';
  person constant uuid := 'a23e48be-57d2-474b-8954-69101aebf7f0';
  flagged_before int;
  flagged_after int;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-04' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0654-hallowell: today is %, outside its window from 2027-01-04 to 2027-01-31', CURRENT_DATE;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE politician_id = person AND office_id IN (old_seat, new_seat);
  IF n <> 2 THEN RAISE EXCEPTION 'dated-act-cc-0654-hallowell: McPherson holds % of the 2 seats today', n; END IF;
  SELECT count(*) INTO flagged_before FROM essentials.offices WHERE is_vacant;

  PERFORM essentials.vacate_office(old_seat, DATE '2027-01-04',
    'became Mayor 2027-01-04, Hallowell City Charter, The City Council, sections 2(g) and 6. CC_0654',
    'resigned');

  SELECT count(*) INTO n FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = DATE '2027-01-04'
    LEFT JOIN essentials.office_current_holder h ON h.office_id = old_seat
    JOIN essentials.office_current_holder c ON c.office_id = new_seat AND c.politician_id = person
   WHERE t.id = old_term AND t.office_id = old_seat AND t.term_end = DATE '2027-01-03' AND t.how_ended = 'resigned' AND h.politician_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'dated-act-cc-0654-hallowell: the old seat is not empty and flagged, or McPherson does not hold the new one'; END IF;
  SELECT count(*) INTO flagged_after FROM essentials.offices WHERE is_vacant;
  IF flagged_after <> flagged_before + 1 THEN
    RAISE EXCEPTION 'dated-act-cc-0654-hallowell: flagged offices went % -> %, expected a rise of 1', flagged_before, flagged_after;
  END IF;
  RAISE NOTICE 'dated-act-cc-0654-hallowell OK: seat vacant from 2027-01-04';
END $body$;
SELECT cron.unschedule('dated-act-cc-0654-hallowell');
$job$);

DO $v$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cron.job j JOIN (VALUES ('dated-act-cc-0654-san-diego', '45 0 3-12 1 *'), ('dated-act-cc-0654-hallowell', '50 0 4-12 1 *')) AS v(name, sched)
      ON j.jobname = v.name AND j.schedule = v.sched
   WHERE j.active AND j.username = 'postgres' AND j.database = current_database();
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0654 V1: % of 2 job(s) scheduled as written', n; END IF;
  RAISE NOTICE 'CC_0654 OK: 2 jobs scheduled, first runs 2027-01-03 00:45 and 2027-01-04 00:50 UTC. Nothing changed today.';
END $v$;

COMMIT;
