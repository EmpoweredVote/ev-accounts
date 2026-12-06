-- CA_0465 — ops.visitor_reach_daily: daily visit totals by country, state and city. No IP, no visitor record.
-- Created 2026-12-04 with Chris Andrews. Steward slot CA_0465. ev-cto decision 0043, option B.
--
-- WHY
--   Funders ask where EV reaches people (for example Monroe County, Indiana). PostHog has carried an approximate
--   city since 2026-12-04 (geo_city), but a visitor with an ad blocker never reaches PostHog. Every EV site calls
--   GET /api/geo on our own API, which blockers do not stop. Ruling 2026-12-04 (Chris): count reach there, as totals
--   only, so blocked visitors are counted without being tracked.
--
-- WHAT
--   One row per (UTC day, country, region, city) with a running count of /api/geo answers. Unknown parts are ''
--   (a primary key cannot hold NULL). The server adds up counts in memory and writes them in batches
--   (src/lib/reachCounter.ts). There is no IP address, no visitor id, no user agent, nothing that links to a person
--   or to PostHog. "visits" counts page loads that called /api/geo and were not answered from the browser's own
--   one-hour cache: roughly one per browser, per site, per hour. It is not a count of unique people.
--   🔴 A day's city row with a very small count can point at one household. Share these totals only grouped
--   (state, county, or a month), and suppress any cell under 5 when they leave EV.
--
-- ACCESS
--   `ops` is not in pgrst.db_schemas and only ev_api holds USAGE on it (CA_0332), so anon and authenticated cannot
--   reach it. Granted explicitly to ev_api: SELECT, INSERT, UPDATE (the batch is an upsert that adds to the count);
--   no DELETE. RLS enabled with policies naming ev_api (ev_api has BYPASSRLS today; the policies keep the table
--   correct if that changes).
--
-- SIZE
--   Bounded by days × places actually seen: a few hundred rows a day at today's traffic. Small; the primary key
--   serves every read.
--
-- IDEMPOTENT: IF NOT EXISTS, DROP POLICY IF EXISTS, REVOKE/GRANT are re-runnable.
-- REVERSAL: DROP TABLE ops.visitor_reach_daily;  (the server logs a failed flush and keeps serving /api/geo)
-- Overwrites no value.

BEGIN;

CREATE SCHEMA IF NOT EXISTS ops;

CREATE TABLE IF NOT EXISTS ops.visitor_reach_daily (
  day     date    NOT NULL,
  country text    NOT NULL DEFAULT '',
  region  text    NOT NULL DEFAULT '',
  city    text    NOT NULL DEFAULT '',
  visits  integer NOT NULL CHECK (visits > 0),
  PRIMARY KEY (day, country, region, city)
);

COMMENT ON TABLE ops.visitor_reach_daily IS
  'Daily /api/geo answers by country, region (state) and city; totals only, no IP or visitor record (CA_0465, ev-cto 0043). Written by src/lib/reachCounter.ts. Share only grouped, cells under 5 suppressed.';

REVOKE ALL ON ops.visitor_reach_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON ops.visitor_reach_daily TO ev_api;

ALTER TABLE ops.visitor_reach_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS visitor_reach_daily_ev_api_select ON ops.visitor_reach_daily;
CREATE POLICY visitor_reach_daily_ev_api_select ON ops.visitor_reach_daily FOR SELECT TO ev_api USING (true);
DROP POLICY IF EXISTS visitor_reach_daily_ev_api_insert ON ops.visitor_reach_daily;
CREATE POLICY visitor_reach_daily_ev_api_insert ON ops.visitor_reach_daily FOR INSERT TO ev_api WITH CHECK (true);
DROP POLICY IF EXISTS visitor_reach_daily_ev_api_update ON ops.visitor_reach_daily;
CREATE POLICY visitor_reach_daily_ev_api_update ON ops.visitor_reach_daily FOR UPDATE TO ev_api USING (true) WITH CHECK (true);

-- Post-verify.
DO $$
DECLARE
  acl text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'ops.visitor_reach_daily'::regclass) THEN
    RAISE EXCEPTION 'CA_0465: RLS is not enabled on ops.visitor_reach_daily';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'ops' AND tablename = 'visitor_reach_daily') <> 3 THEN
    RAISE EXCEPTION 'CA_0465: expected 3 policies on ops.visitor_reach_daily';
  END IF;
  IF NOT (has_table_privilege('ev_api', 'ops.visitor_reach_daily', 'SELECT')
          AND has_table_privilege('ev_api', 'ops.visitor_reach_daily', 'INSERT')
          AND has_table_privilege('ev_api', 'ops.visitor_reach_daily', 'UPDATE')) THEN
    RAISE EXCEPTION 'CA_0465: ev_api lacks SELECT, INSERT or UPDATE';
  END IF;
  IF has_table_privilege('ev_api', 'ops.visitor_reach_daily', 'DELETE') THEN
    RAISE EXCEPTION 'CA_0465: ev_api must not DELETE reach totals';
  END IF;
  IF has_table_privilege('anon', 'ops.visitor_reach_daily', 'SELECT') OR has_table_privilege('authenticated', 'ops.visitor_reach_daily', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0465: anon or authenticated can read ops.visitor_reach_daily';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'ops' AND table_name = 'visitor_reach_daily'
             AND column_name NOT IN ('day', 'country', 'region', 'city', 'visits')) THEN
    RAISE EXCEPTION 'CA_0465: ops.visitor_reach_daily has a column beyond day/country/region/city/visits';
  END IF;
  SELECT relacl::text INTO acl FROM pg_class WHERE oid = 'ops.visitor_reach_daily'::regclass;
  RAISE NOTICE 'CA_0465: ops.visitor_reach_daily ready; acl %', acl;
END $$;

COMMIT;
