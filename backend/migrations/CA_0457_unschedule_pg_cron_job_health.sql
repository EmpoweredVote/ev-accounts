-- CA_0457_unschedule_pg_cron_job_health.sql
-- Stops pg_cron from starting the daily job-health alarm. The alarm now runs as the Render cron ev-jobs-job-health
-- (ev-infra), so that a run which cannot send its alert email exits 1 and Render's own failure email reaches the
-- admins. ev-cto watchlist #110: the alarm sends through Resend, so a revoked Resend key silenced it; started from
-- pg_cron, its failure became an HTTP 500 that only the alarm itself reads.
--
-- Created 2026-12-03 with Chris Andrews. Steward slot CA_0457.
-- APPLIED to prod 2026-12-03 ~20:45 UTC, after ev-jobs-job-health (crn-dc8t6neq1p3s73fijvr0) ran green at 20:41 UTC
--   (Resend key ok, alert emailed). Post-verify passed: ev-job-health gone, 19 other pg_cron jobs remain.
--
-- 🔴 APPLY ONLY AFTER ev-jobs-job-health HAS RUN ONCE, GREEN, ON RENDER. Until then this pg_cron job is the only
-- thing that starts the alarm. Both running for a day sends at most two copies of the same alert; that is harmless.
-- Apply as postgres (Supabase MCP or SQL editor): ev_api cannot read the cron schema.
--
-- OLD VALUE (cron.job, read 2026-12-03; the token is read from Vault at run time, not stored here):
--   jobid 26, jobname 'ev-job-health', schedule '0 13 * * *', active true, username postgres, command:
--     select net.http_post(url := 'https://accounts-api.empowered.vote/internal/jobs/job-health',
--       body := '{}'::jsonb,
--       headers := jsonb_build_object('Content-Type','application/json','X-Admin-Token',(select decrypted_secret from vault.decrypted_secrets where name='admin_ingest_token')),
--       timeout_milliseconds := 5000);
-- To undo: run that command back through cron.schedule('ev-job-health', '0 13 * * *', $$ … $$).
--
-- The POST /internal/jobs/job-health route stays: it is still a way to run the check by hand.
-- Idempotent: a second run finds no job and does nothing.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ev-job-health') THEN
    PERFORM cron.unschedule('ev-job-health');
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ev-job-health') THEN
    RAISE EXCEPTION 'CA_0457 post-verify: pg_cron job ev-job-health still exists';
  END IF;
  -- The other jobs must be untouched: unschedule by name removes one row, never a pattern.
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname <> 'ev-job-health') THEN
    RAISE EXCEPTION 'CA_0457 post-verify: no other pg_cron job remains; expected the rest to be untouched';
  END IF;
END $$;
