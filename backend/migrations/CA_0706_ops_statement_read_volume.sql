-- CA_0706_ops_statement_read_volume.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3,
-- worker G1: big-table read guard 3).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; gates passed: 4,764 counters visible, 0 without an id) under Chris's
-- blanket yes (follow-ups run 3). Controls watched failing first: RLS off, anon SELECT granted, counters limited to own role.
--
-- =============================================================================
-- CA_0706: the daily read-volume check's snapshot table and its two readers of pg_stat_statements
-- =============================================================================
-- WHY: run-3 migration CA_0704 full-scanned essentials.legislative_votes four times (~22 GB of the daily Disk IO budget,
-- ev-cto 0038) and nothing reported it. Chris approved (2026-12-10) a daily check: job-health (rule (l),
-- src/lib/readVolume.ts) reports any query whose pg_stat_statements block-read count (shared_blks_read, 8 kB blocks)
-- grew by more than 1 GiB since the last daily check. 🔴 pg_stat_statements is shared and must never be reset, so the
-- check keeps yesterday's counters here and compares.
--
-- WHAT:
--   ops.statement_read_snapshot      — the counters the last check saw. job-health replaces its contents once a day
--                                      (~5,000 rows at most: pg_stat_statements.max). RLS on; ev_api only.
--   ops.statement_read_counters()    — SECURITY DEFINER: numbers only (no query text), every role's queries.
--   ops.statement_query_text(ids)    — SECURITY DEFINER: the text of the named queries only, cut to 500 characters,
--                                      a PASSWORD literal blanked. job-health asks only for the queries over the line.
-- Both are definer functions because job-health runs as ev_api, which sees other roles' counters with a NULL queryid
-- and no text. The owner (postgres) holds pg_read_all_stats. Same pattern as ops.pg_cron_health() (CA_0332).
--
-- OVERWRITES: nothing (new objects only).
-- IO: pg_stat_statements lives in shared memory; the text function also reads its query-text file. No table is read.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0706_ops_statement_read_volume.sql
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS ops;

CREATE TABLE IF NOT EXISTS ops.statement_read_snapshot (
  userid           oid         NOT NULL,
  dbid             oid         NOT NULL,
  queryid          bigint      NOT NULL,
  toplevel         boolean     NOT NULL,
  shared_blks_read bigint      NOT NULL CHECK (shared_blks_read >= 0),
  -- pg_stat_statements_info.stats_reset when the snapshot was taken: a later reset means the counters restarted.
  stats_reset      timestamptz,
  taken_at         timestamptz NOT NULL,
  PRIMARY KEY (userid, dbid, queryid, toplevel)
);

COMMENT ON TABLE ops.statement_read_snapshot IS
  'pg_stat_statements block-read counters as the last daily job-health read-volume check saw them (CA_0706, '
  'src/lib/readVolume.ts). Replaced whole once a day. Never reset pg_stat_statements itself: it is shared.';

REVOKE ALL ON ops.statement_read_snapshot FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON ops.statement_read_snapshot TO ev_api;

ALTER TABLE ops.statement_read_snapshot ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS statement_read_snapshot_ev_api_all ON ops.statement_read_snapshot;
CREATE POLICY statement_read_snapshot_ev_api_all ON ops.statement_read_snapshot
  FOR ALL TO ev_api USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION ops.statement_read_counters()
RETURNS TABLE (
  userid           oid,
  dbid             oid,
  queryid          bigint,
  toplevel         boolean,
  shared_blks_read bigint,
  calls            bigint,
  rolname          text,
  stats_reset      timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.userid, s.dbid, s.queryid, s.toplevel, s.shared_blks_read, s.calls, r.rolname::text, i.stats_reset
    FROM extensions.pg_stat_statements(false) s
    LEFT JOIN pg_catalog.pg_roles r ON r.oid = s.userid
   CROSS JOIN extensions.pg_stat_statements_info() i
   WHERE s.queryid IS NOT NULL;
$$;

COMMENT ON FUNCTION ops.statement_read_counters() IS
  'Every pg_stat_statements entry''s block-read counter, without query text (CA_0706). Read by job-health rule (l).';

CREATE OR REPLACE FUNCTION ops.statement_query_text(p_queryids bigint[])
RETURNS TABLE (
  queryid bigint,
  query   text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT DISTINCT ON (s.queryid)
         s.queryid,
         left(regexp_replace(s.query, '(PASSWORD\s+)''([^'']|'''')*''', '\1''***''', 'gi'), 500)
    FROM extensions.pg_stat_statements(true) s
   WHERE s.queryid = ANY (p_queryids)
   ORDER BY s.queryid, s.shared_blks_read DESC;
$$;

COMMENT ON FUNCTION ops.statement_query_text(bigint[]) IS
  'The text of the named pg_stat_statements queries, cut to 500 characters, PASSWORD literals blanked (CA_0706). '
  'job-health rule (l) asks only for the queries over its 1 GiB line.';

REVOKE ALL ON FUNCTION ops.statement_read_counters() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ops.statement_query_text(bigint[]) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA ops TO ev_api;
GRANT EXECUTE ON FUNCTION ops.statement_read_counters() TO ev_api;
GRANT EXECUTE ON FUNCTION ops.statement_query_text(bigint[]) TO ev_api;

DO $$
DECLARE
  v_rows int;
  v_null_ids int;
  v_top bigint;
  v_text text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'ops.statement_read_snapshot'::regclass) THEN
    RAISE EXCEPTION 'CA_0706: RLS is not enabled on ops.statement_read_snapshot';
  END IF;
  IF has_table_privilege('anon', 'ops.statement_read_snapshot', 'SELECT')
     OR has_table_privilege('authenticated', 'ops.statement_read_snapshot', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0706: anon or authenticated can read ops.statement_read_snapshot';
  END IF;
  IF NOT (has_table_privilege('ev_api', 'ops.statement_read_snapshot', 'SELECT')
          AND has_table_privilege('ev_api', 'ops.statement_read_snapshot', 'INSERT')
          AND has_table_privilege('ev_api', 'ops.statement_read_snapshot', 'DELETE')) THEN
    RAISE EXCEPTION 'CA_0706: ev_api lacks SELECT, INSERT or DELETE on ops.statement_read_snapshot';
  END IF;
  IF has_function_privilege('anon', 'ops.statement_read_counters()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'ops.statement_query_text(bigint[])', 'EXECUTE')
     OR has_function_privilege('anon', 'ops.statement_query_text(bigint[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'CA_0706: anon or authenticated can execute a read-volume function';
  END IF;
  IF NOT (has_function_privilege('ev_api', 'ops.statement_read_counters()', 'EXECUTE')
          AND has_function_privilege('ev_api', 'ops.statement_query_text(bigint[])', 'EXECUTE')) THEN
    RAISE EXCEPTION 'CA_0706: ev_api cannot execute the read-volume functions';
  END IF;

  -- The functions must see every role's queries WITH their ids: a NULL queryid is what a role without
  -- pg_read_all_stats sees, and would leave the daily check blind.
  SELECT count(*), count(*) FILTER (WHERE queryid IS NULL) INTO v_rows, v_null_ids FROM ops.statement_read_counters();
  IF v_rows = 0 THEN RAISE EXCEPTION 'CA_0706: ops.statement_read_counters() returned no rows'; END IF;
  IF NOT EXISTS (SELECT 1 FROM ops.statement_read_counters() c WHERE c.rolname IS DISTINCT FROM current_user) THEN
    RAISE EXCEPTION 'CA_0706: ops.statement_read_counters() shows only % queries: other roles are hidden', current_user;
  END IF;
  SELECT c.queryid INTO v_top FROM ops.statement_read_counters() c ORDER BY c.shared_blks_read DESC LIMIT 1;
  SELECT t.query INTO v_text FROM ops.statement_query_text(ARRAY[v_top]) t;
  IF v_text IS NULL OR length(v_text) > 500 THEN
    RAISE EXCEPTION 'CA_0706: ops.statement_query_text() gave no text (or more than 500 characters) for queryid %', v_top;
  END IF;
  RAISE NOTICE 'CA_0706 OK: % counters visible (% with no id), top reader''s text readable', v_rows, v_null_ids;
END $$;

COMMIT;
