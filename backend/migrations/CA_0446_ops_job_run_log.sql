-- CA_0446 — ops.job_run_log: one row per finished run of a scheduled job, for the job-health alarm.
-- Created 2026-11-29 with Chris Andrews. Steward slot CA_0446.
--
-- WHY
--   job-health (CA_0332, src/lib/jobHealth.ts) proves a Render cron job ran by reading a table that job writes. The
--   congressional leadership check (job `leadership-drift`, Render ev-jobs-leadership-drift) writes to
--   essentials.legislative_leadership_roles only when leadership changes, so an uneventful week leaves no trace and
--   nothing could tell a job that stopped from a quiet one. Ruling 2026-11-29: do not build a new alarm; record what
--   each run read, and let job-health raise a problem when (a) no run finished in 8 days, or (b) the last run read an
--   implausible number of current federal leadership rows (outside 20-40, against 27 today).
--
-- WHAT
--   ops.job_run_log (id, job, finished_at, ok, metrics jsonb). Generic on purpose: any job without a natural proof of
--   run can write one row at the end of each run. leadership-drift writes { ours_rows, ours_house, ours_senate,
--   roles_compared, sources: {name: roles | null}, findings, written, applied, held, stopped, write_failed, emailed }.
--   Rows are small (one a run); nothing here is aggregated beyond max() per job, which the (job, finished_at) index
--   answers.
--
-- ACCESS
--   `ops` is not in pgrst.db_schemas and only ev_api holds USAGE on it (CA_0332), so anon and authenticated cannot
--   reach this table at all. Even so, per backend/migrations/CLAUDE.md: privileges are granted explicitly to the one
--   role that needs them (ev_api: SELECT, INSERT — no UPDATE or DELETE: a run log is append-only), RLS is enabled,
--   and the policies name ev_api. ev_api has BYPASSRLS today; the policies keep the table correct if that changes.
--
-- IDEMPOTENT: IF NOT EXISTS, DROP POLICY IF EXISTS, REVOKE/GRANT are re-runnable.
-- REVERSAL: DROP TABLE ops.job_run_log;  (nothing else reads it but job-health, whose proof then reports "no proof")
-- Overwrites no value.

BEGIN;

CREATE SCHEMA IF NOT EXISTS ops;

CREATE TABLE IF NOT EXISTS ops.job_run_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job         text        NOT NULL CHECK (btrim(job) <> ''),
  finished_at timestamptz NOT NULL DEFAULT now(),
  ok          boolean     NOT NULL,
  metrics     jsonb       NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metrics) = 'object')
);

COMMENT ON TABLE ops.job_run_log IS
  'One row per finished run of a scheduled job that has no other proof of run (CA_0446). Read by job-health (src/lib/jobHealth.ts).';

CREATE INDEX IF NOT EXISTS job_run_log_job_finished_idx ON ops.job_run_log (job, finished_at DESC);

REVOKE ALL ON ops.job_run_log FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON ops.job_run_log TO ev_api;

ALTER TABLE ops.job_run_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS job_run_log_ev_api_select ON ops.job_run_log;
CREATE POLICY job_run_log_ev_api_select ON ops.job_run_log FOR SELECT TO ev_api USING (true);
DROP POLICY IF EXISTS job_run_log_ev_api_insert ON ops.job_run_log;
CREATE POLICY job_run_log_ev_api_insert ON ops.job_run_log FOR INSERT TO ev_api WITH CHECK (true);

-- Post-verify.
DO $$
DECLARE
  acl text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'ops.job_run_log'::regclass) THEN
    RAISE EXCEPTION 'CA_0446: RLS is not enabled on ops.job_run_log';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'ops' AND tablename = 'job_run_log') <> 2 THEN
    RAISE EXCEPTION 'CA_0446: expected 2 policies on ops.job_run_log';
  END IF;
  IF NOT has_table_privilege('ev_api', 'ops.job_run_log', 'INSERT') OR NOT has_table_privilege('ev_api', 'ops.job_run_log', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0446: ev_api lacks SELECT or INSERT';
  END IF;
  IF has_table_privilege('ev_api', 'ops.job_run_log', 'DELETE') OR has_table_privilege('ev_api', 'ops.job_run_log', 'UPDATE') THEN
    RAISE EXCEPTION 'CA_0446: ev_api must not UPDATE or DELETE the run log';
  END IF;
  IF has_table_privilege('anon', 'ops.job_run_log', 'SELECT') OR has_table_privilege('authenticated', 'ops.job_run_log', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0446: anon or authenticated can read ops.job_run_log';
  END IF;
  SELECT relacl::text INTO acl FROM pg_class WHERE oid = 'ops.job_run_log'::regclass;
  RAISE NOTICE 'CA_0446: ops.job_run_log ready; acl %', acl;
END $$;

COMMIT;
