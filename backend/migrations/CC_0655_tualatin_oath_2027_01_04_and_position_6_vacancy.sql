-- CC_0655 — Tualatin, Oregon: the oath is 2027-01-04, not 2027-01-05; and schedule the Position 6 vacancy for that day.
--
-- PART 1, TODAY. CA_0842 starts Mayor Valerie Pratt and Position 5 Beth Dittman on 2027-01-05, and ends Frank Bubenik and Octavio Gonzalez on
--   01-04. Its sources print the results, not an oath day. The city's notice: "City Council Swearing In Ceremony", "January 4, 2027 at 5:30 PM",
--   "Mayor Valerie Pratt and Councilors Maria Reyes (Position 1), Bridget Brooks (Position 3), and Beth Dittman (Position 5). Each will take the
--   oath of office during the ceremony" (tualatinoregon.gov/meetings/city-council-swearing-in-ceremony/, read 2027-01-01). January 5 is the council's interviews
--   for Position 6. Both newcomers move to 01-04 and both predecessors end 01-03.
-- PART 2, JOB dated-act-cc-0655, first run 2027-01-04 00:55 UTC (4:55pm Pacific on January 3), then daily to January 12. Pratt leaves Position 6
--   to be Mayor; that term has no end date, so Pratt would show in both seats. The job ends it on 01-03 and flags the seat (essentials.vacate_office).
--   Same pattern as CC_0653: a refusal writes nothing and keeps the job; it refuses if Pratt does not hold both seats; it cannot see the oath.
--   SOURCE: "This means that beginning January 2027, Position 6 will be vacant"; "City Council Appointment January 11, 2027"
--   (tualatinoregon.gov/city-council/elections/council-vacancy-position-6/, read 2027-01-01).
--   ▶ THEN: seat the appointee (expected 2027-01-11, term to 2028-12-31) and clear the flag in the same migration.
-- how_ended 'resigned' is the nearest allowed value for leaving mid-term for another office.
--
-- OLD VALUES (read 2027-01-01). Part 1: term_start 2027-01-05 on 0def072e-4885-4c64-8460-fda1f5629804 (Pratt) and c97b2754-104d-44ae-9e4b-ea623201da15
--   (Dittman); term_end 2027-01-04 on 4ef9243e-fdcc-402a-8bc5-7c838eaa9b44 (Bubenik) and 8ce848de-133d-49bd-9a26-c76b5b0cf66f (Gonzalez).
--   Part 2: office 85178463-794a-4522-adc4-029f1d7cd16f is_vacant false, vacant_since NULL; term 00bfccd8-7c79-4697-b475-a481d916c8c4
--   (from 2019-08-12) term_end NULL, how_ended NULL.
-- CHECK after the date: SELECT jobname FROM cron.job WHERE jobname = 'dated-act-cc-0655'; a finished act is gone.
-- ROLLBACK: SELECT cron.unschedule('dated-act-cc-0655'); put the values above back (starts first, then ends) and cut the sources at
--   ' | CC_0655: ' and ' | vacated: '.
--
-- @incumbency-decision: no-effect — the four terms cover the same election days as before; only 2027-01-04 changes hands
-- @profile-decision: no-newcomer — seats nobody new; Pratt and Dittman were seated by CA_0842

BEGIN;

DO $p$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-04' THEN RAISE EXCEPTION 'CC_0655 P1: today is %; vacate the seat by hand', CURRENT_DATE; END IF;
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'dated-act-cc-0655';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0655 P2: the job already exists'; END IF;
  IF current_setting('cron.use_background_workers') <> 'off' OR current_setting('cron.timezone') <> 'GMT' THEN
    RAISE EXCEPTION 'CC_0655 P3: pg_cron settings changed; re-check that a command is one transaction and times are UTC';
  END IF;
  SELECT count(*) INTO n FROM (VALUES
      ('00bfccd8-7c79-4697-b475-a481d916c8c4'::uuid, '85178463-794a-4522-adc4-029f1d7cd16f'::uuid, 'c4fd4fc9-8c63-4711-955f-cbec5e6cc985'::uuid, '0def072e-4885-4c64-8460-fda1f5629804'::uuid, '081b6176-4d89-4d42-961e-e02a2f781b0c'::uuid, DATE '2027-01-05')
    ) AS v(old_term, old_seat, person, new_term, new_seat, starts)
    JOIN essentials.office_terms t ON t.id = v.old_term AND t.office_id = v.old_seat AND t.politician_id = v.person AND t.term_end IS NULL AND t.how_ended IS NULL
    JOIN essentials.offices o ON o.id = v.old_seat AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.office_terms c ON c.id = v.new_term AND c.office_id = v.new_seat AND c.politician_id = v.person AND c.term_start = v.starts AND c.term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0655 P4: Position 6 or the mayoral term is not as read on 2027-01-01'; END IF;
END $p$;

DO $w$
DECLARE n int;
BEGIN
  UPDATE essentials.office_terms SET term_end = DATE '2027-01-03', source = source || ' | CC_0655: end was 2027-01-04; tualatinoregon.gov/meetings/city-council-swearing-in-ceremony/'
   WHERE id IN ('4ef9243e-fdcc-402a-8bc5-7c838eaa9b44', '8ce848de-133d-49bd-9a26-c76b5b0cf66f') AND term_end = DATE '2027-01-04';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0655 W1: % of 2 outgoing terms moved', n; END IF;
  UPDATE essentials.office_terms SET term_start = DATE '2027-01-04', source = source || ' | CC_0655: start was 2027-01-05; tualatinoregon.gov/meetings/city-council-swearing-in-ceremony/'
   WHERE id IN ('0def072e-4885-4c64-8460-fda1f5629804', 'c97b2754-104d-44ae-9e4b-ea623201da15') AND term_start = DATE '2027-01-05' AND term_end IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0655 W2: % of 2 incoming terms moved', n; END IF;
END $w$;

SELECT cron.schedule('dated-act-cc-0655', '55 0 4-12 1 *', $job$
DO $body$
DECLARE
  n int;
  old_seat constant uuid := '85178463-794a-4522-adc4-029f1d7cd16f';
  old_term constant uuid := '00bfccd8-7c79-4697-b475-a481d916c8c4';
  new_seat constant uuid := '081b6176-4d89-4d42-961e-e02a2f781b0c';
  person constant uuid := 'c4fd4fc9-8c63-4711-955f-cbec5e6cc985';
  flagged_before int;
  flagged_after int;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-04' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0655: today is %, outside its window from 2027-01-04 to 2027-01-31', CURRENT_DATE;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE politician_id = person AND office_id IN (old_seat, new_seat);
  IF n <> 2 THEN RAISE EXCEPTION 'dated-act-cc-0655: Pratt holds % of the 2 seats today', n; END IF;
  SELECT count(*) INTO flagged_before FROM essentials.offices WHERE is_vacant;

  PERFORM essentials.vacate_office(old_seat, DATE '2027-01-04',
    'became Mayor 2027-01-04, tualatinoregon.gov/city-council/elections/council-vacancy-position-6/. CC_0655',
    'resigned');

  SELECT count(*) INTO n FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = DATE '2027-01-04'
    LEFT JOIN essentials.office_current_holder h ON h.office_id = old_seat
    JOIN essentials.office_current_holder c ON c.office_id = new_seat AND c.politician_id = person
   WHERE t.id = old_term AND t.office_id = old_seat AND t.term_end = DATE '2027-01-03' AND t.how_ended = 'resigned' AND h.politician_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'dated-act-cc-0655: the old seat is not empty and flagged, or Pratt does not hold the new one'; END IF;
  SELECT count(*) INTO flagged_after FROM essentials.offices WHERE is_vacant;
  IF flagged_after <> flagged_before + 1 THEN
    RAISE EXCEPTION 'dated-act-cc-0655: flagged offices went % -> %, expected a rise of 1', flagged_before, flagged_after;
  END IF;
  RAISE NOTICE 'dated-act-cc-0655 OK: seat vacant from 2027-01-04';
END $body$;
SELECT cron.unschedule('dated-act-cc-0655');
$job$);

DO $v$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.office_terms a JOIN essentials.office_terms b ON b.office_id = a.office_id
     AND a.term_end = DATE '2027-01-03' AND b.term_start = DATE '2027-01-04'
   WHERE (a.id, b.id) IN (('4ef9243e-fdcc-402a-8bc5-7c838eaa9b44', '0def072e-4885-4c64-8460-fda1f5629804'), ('8ce848de-133d-49bd-9a26-c76b5b0cf66f', 'c97b2754-104d-44ae-9e4b-ea623201da15'));
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0655 V1: % of 2 handovers are on 2027-01-04', n; END IF;
  SELECT count(*) INTO n FROM cron.job j JOIN (VALUES ('dated-act-cc-0655', '55 0 4-12 1 *')) AS v(name, sched)
      ON j.jobname = v.name AND j.schedule = v.sched
   WHERE j.active AND j.username = 'postgres' AND j.database = current_database();
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0655 V2: % of 1 job(s) scheduled as written', n; END IF;
  RAISE NOTICE 'CC_0655 OK: oath day corrected on 2 seats; job scheduled, first run 2027-01-04 00:55 UTC.';
END $v$;

COMMIT;
