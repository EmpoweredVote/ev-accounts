-- 1967_office_designation_cron.sql
--
-- Turns on the designation sweep: three pg_cron jobs over the functions in migrations 1964 and 1965. This is the only
-- file of the set that makes anything run by itself.
--
--   ev-designation-sweep          daily  01:25 UTC   put offices.title in step with the dated windows
--   ev-designation-sweep-assert   daily  01:35 UTC   raise if the sweep stopped or met something it could not explain
--   ev-designation-review-weekly  Monday 01:45 UTC   raise if a designation lapsed with no successor recorded
--
-- ⚠ THE WEEKLY JOB FAILS ON PURPOSE. A failed pg_cron job already reaches a person through job health, so raising is
--   how it says work is owed; the message starts `REVIEW OWED (not a job failure)`. jobHealth.ts (REMINDER_JOBS) reports it
--   for 24 hours per run, so it arrives weekly, not daily. Renaming the job breaks that.
--
-- ⚠ APPLY ONLY AFTER the jobHealth.ts change is deployed, so the alarm exists before the jobs it watches.
--
-- ⚠ Job health cuts a message at 200 characters, so the query that gives the full list comes before the names.
--
-- 01:25-01:45 is clear of every other job except the hourly and five-minute ones. cron.schedule replaces by job name,
-- so this file can be run again.
--
-- Design: docs/superpowers/specs/2026-12-27-rotating-designation-expiry-design.md, sections 7.4 and 7.7.
-- ROLLBACK: SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname LIKE 'ev-designation-%';
--
-- No @incumbency-decision line: this file does not write essentials.office_terms.

BEGIN;

SELECT cron.schedule('ev-designation-sweep', '25 1 * * *',
  'SELECT essentials.sweep_office_designations()');

SELECT cron.schedule('ev-designation-sweep-assert', '35 1 * * *',
  'SELECT essentials.assert_last_office_designation_sweep_ok()');

SELECT cron.schedule('ev-designation-review-weekly', '45 1 * * 1', $cmd$DO $review$
DECLARE n int; v text;
BEGIN
  SELECT count(*), string_agg(format('%s %s, ended %s (%s%s)', government_name, designation, expired_on, expiry_basis,
                                     CASE WHEN holdover THEN ', holdover' ELSE '' END), '; ')
    INTO n, v FROM essentials.review_office_designations();
  IF n > 0 THEN
    RAISE EXCEPTION 'REVIEW OWED (not a job failure): % lapsed with no successor. Full list: SELECT * FROM essentials.review_office_designations(). %', n, v;
  END IF;
END $review$$cmd$);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cron.job
   WHERE active AND username = 'postgres'
     AND (jobname, schedule) IN (('ev-designation-sweep', '25 1 * * *'), ('ev-designation-sweep-assert', '35 1 * * *'),
                                 ('ev-designation-review-weekly', '45 1 * * 1'));
  IF n <> 3 THEN RAISE EXCEPTION '1967 FAILED: expected 3 active designation jobs owned by postgres, found %.', n; END IF;
END $$;

COMMIT;
