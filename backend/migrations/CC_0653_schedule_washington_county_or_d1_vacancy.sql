-- CC_0653 — schedule, through pg_cron, the vacancy of Washington County, Oregon, commissioner District 1 on 2027-01-04.
--
-- WHY. Nafisa Fai was elected County Chair; that term (CA_0842) starts 2027-01-04 by itself. Fai's District 1 term has no end date, so from
--   that day Fai would show in both seats. This ends the District 1 term on 2027-01-03 and flags the seat, together, with
--   essentials.vacate_office: a closed term with no flag makes a seat disappear from address search (CC_0590).
-- JOB dated-act-cc-0653, first run 2027-01-04 00:35 UTC (4:35pm Pacific on January 3), then daily to January 12. Same pattern as CC_0630.
--   One transaction: a refusal writes nothing, keeps the job and tries again the next day. It refuses if Fai does not hold both seats
--   that day. Nobody else can be on file for District 1 while Fai's term is open (office_terms_no_overlap). It removes itself when it succeeds.
--   It cannot see who took the oath.
--
-- SOURCE (the county, read 2027-01-01 UTC): "Once Fai begins her term in January as chair of the Washington County Board, another vacancy will
--   occur for the position representing Commissioner District 1. As called for in the Washington County Charter, the board will have 60 days
--   starting on January 4, 2027 – the date that newly elected board members will take office – to appoint a qualified resident"
--   (washingtoncountyor.gov/bcc/news/2026/12/09/jerry-willey-appointed-chair-washington-county-board-commissioners).
--   ▶ THEN: seat the appointee on the day of the oath and clear the flag in the same migration. The appointment is due by 2027-03-05.
-- how_ended 'resigned' is the nearest allowed value for leaving mid-term for another office, as CA_0842 recorded for Willey in District 4.
--
-- OLD VALUES the job overwrites (read 2027-01-01 UTC): office 43fcca17-1da7-43cc-848f-4e6de8295771 is_vacant false, vacant_since NULL;
--   term a8afa7d0-7b53-40ea-9b98-40e7a1de1d45 (from 2021-01-04) term_end NULL, how_ended NULL.
-- CHECK after the date: SELECT jobname FROM cron.job WHERE jobname = 'dated-act-cc-0653'; a finished act is gone.
-- ROLLBACK: SELECT cron.unschedule('dated-act-cc-0653'); once it has run, put the values above back and cut the source at ' | vacated: '.
--
-- @incumbency-decision: no-effect — writes no term_start, and no 2026 race is linked to this office
-- @profile-decision: no-newcomer — seats nobody

BEGIN;

DO $p$
DECLARE n int;
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-04' THEN RAISE EXCEPTION 'CC_0653 P1: today is %; vacate the seat by hand', CURRENT_DATE; END IF;
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'dated-act-cc-0653';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0653 P2: the job already exists'; END IF;
  IF current_setting('cron.use_background_workers') <> 'off' OR current_setting('cron.timezone') <> 'GMT' THEN
    RAISE EXCEPTION 'CC_0653 P3: pg_cron settings changed; re-check that a command is one transaction and times are UTC';
  END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id AND o.title = 'Commissioner, District 1' AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = 'Nafisa Fai'
    JOIN essentials.office_terms c ON c.id = '8efd6d29-4405-445f-b88d-d3d9db5d4882' AND c.politician_id = t.politician_id
                                  AND c.office_id = 'f9ab2148-38ff-467d-b3c0-b4dea03b1bd5' AND c.term_start = DATE '2027-01-04' AND c.term_end IS NULL
   WHERE t.id = 'a8afa7d0-7b53-40ea-9b98-40e7a1de1d45' AND t.office_id = '43fcca17-1da7-43cc-848f-4e6de8295771'
     AND t.term_end IS NULL AND t.how_ended IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0653 P4: District 1 or the chair term is not as read on 2027-01-01'; END IF;
END $p$;

SELECT cron.schedule('dated-act-cc-0653', '35 0 4-12 1 *', $job$
DO $body$
DECLARE
  n int;
  d1 constant uuid := '43fcca17-1da7-43cc-848f-4e6de8295771';
  d1_term constant uuid := 'a8afa7d0-7b53-40ea-9b98-40e7a1de1d45';
  chair constant uuid := 'f9ab2148-38ff-467d-b3c0-b4dea03b1bd5';
  fai constant uuid := 'a1fe6f71-0d44-4c85-957f-06ffb6a4f825';
  flagged_before int;
  flagged_after int;
BEGIN
  IF CURRENT_DATE < DATE '2027-01-04' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION 'dated-act-cc-0653: today is %, outside its window from 2027-01-04 to 2027-01-31', CURRENT_DATE;
  END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder WHERE politician_id = fai AND office_id IN (d1, chair);
  IF n <> 2 THEN RAISE EXCEPTION 'dated-act-cc-0653: Fai holds % of the 2 seats today', n; END IF;
  SELECT count(*) INTO flagged_before FROM essentials.offices WHERE is_vacant;

  PERFORM essentials.vacate_office(d1, DATE '2027-01-04',
    'became County Chair 2027-01-04, washingtoncountyor.gov/bcc/news/2026/12/09/jerry-willey-appointed-chair-washington-county-board-commissioners. CC_0653',
    'resigned');

  SELECT count(*) INTO n FROM essentials.office_terms t
    JOIN essentials.offices o ON o.id = t.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = DATE '2027-01-04'
    LEFT JOIN essentials.office_current_holder h ON h.office_id = d1
    JOIN essentials.office_current_holder c ON c.office_id = chair AND c.politician_id = fai
   WHERE t.id = d1_term AND t.office_id = d1 AND t.term_end = DATE '2027-01-03' AND t.how_ended = 'resigned' AND h.politician_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'dated-act-cc-0653: District 1 is not empty and flagged, or Fai is not chair'; END IF;
  SELECT count(*) INTO flagged_after FROM essentials.offices WHERE is_vacant;
  IF flagged_after <> flagged_before + 1 THEN
    RAISE EXCEPTION 'dated-act-cc-0653: flagged offices went % -> %, expected a rise of 1', flagged_before, flagged_after;
  END IF;
  RAISE NOTICE 'dated-act-cc-0653 OK: District 1 vacant from 2027-01-04; Fai is chair';
END $body$;
SELECT cron.unschedule('dated-act-cc-0653');
$job$);

DO $v$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cron.job WHERE jobname = 'dated-act-cc-0653' AND active AND username = 'postgres'
     AND schedule = '35 0 4-12 1 *' AND database = current_database();
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0653 V1: the job is not scheduled as written'; END IF;
  RAISE NOTICE 'CC_0653 OK: job scheduled, first run 2027-01-04 00:35 UTC. Nothing changed today.';
END $v$;

COMMIT;
