-- CA_0710_ops_statement_read_reported.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (ops worker: job-health
-- rule (l) emails only new offenders).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; 66 queries seeded; gates passed). Controls watched failing first:
-- RLS off, anon SELECT granted, seed line raised 1000x (0 seeded).
--
-- =============================================================================
-- CA_0710: the list of queries job-health rule (l) has already emailed
-- =============================================================================
-- WHY: rule (l) (CA_0706, src/lib/readVolume.ts) reports every query that read more than 1 GiB from disk since the last
-- daily check. Its first measurement (2026-12-10, since the counters' reset on 2026-12-08) found 66 such queries, most of
-- them app queries that run every day, so the email would repeat them daily. Chris (2026-12-10): email only NEW
-- offenders. A query (its queryid) is emailed the first time it crosses 1 GiB, and again only when its daily read
-- reaches 3x the daily read it was last emailed at. Repeats go to the job log. This table is that memory.
--
-- WHAT:
--   ops.statement_read_reported — one row per queryid emailed. reported_daily_blocks (8 kB blocks a day) is the base for
--                                 the 3x jump rule; job-health writes it only after the email went out. last_seen_* is
--                                 the latest log-only sighting. RLS on; ev_api SELECT/INSERT/UPDATE only.
--   SEED: the queries over 1 GiB right now (the first measurement's 66, plus any since). The #2158 session already
--   reported them to Chris on 2026-12-10, so they start as reported (reason 'seeded') and the first daily email names
--   only queries that are new after this migration. Their daily read is their read since the counters' reset divided by
--   the days since then, the same measure job-health uses.
--
-- OVERWRITES: nothing (a new table; ON CONFLICT DO NOTHING on a re-run).
-- IO: reads pg_stat_statements' shared memory and query-text file through the CA_0706 functions. No table is read.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0710_ops_statement_read_reported.sql
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS ops.statement_read_reported (
  queryid                bigint      PRIMARY KEY,
  first_reported_at      timestamptz NOT NULL,
  last_reported_at       timestamptz NOT NULL,
  -- The daily read (8 kB blocks a day) in the last email: a later daily read of 3x this or more is emailed as a jump.
  reported_daily_blocks  bigint      NOT NULL CHECK (reported_daily_blocks > 0),
  reason                 text        NOT NULL CHECK (reason IN ('seeded', 'new', 'jump')),
  -- The latest log-only sighting (a repeat that was not emailed).
  last_seen_at           timestamptz,
  last_seen_daily_blocks bigint,
  -- Cut to 500 characters, a PASSWORD literal blanked: for a person reading the table, never parsed.
  query_text             text
);

COMMENT ON TABLE ops.statement_read_reported IS
  'Queries job-health rule (l) has already emailed for reading over 1 GiB a day from disk (CA_0710, '
  'src/lib/readVolume.ts). A query here is emailed again only when its daily read reaches 3x reported_daily_blocks.';

REVOKE ALL ON ops.statement_read_reported FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON ops.statement_read_reported TO ev_api;

ALTER TABLE ops.statement_read_reported ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS statement_read_reported_ev_api_all ON ops.statement_read_reported;
CREATE POLICY statement_read_reported_ev_api_all ON ops.statement_read_reported
  FOR ALL TO ev_api USING (true) WITH CHECK (true);

-- Seed: the same per-counter line as rule (l) (more than 131,072 blocks = 1 GiB), summed by queryid.
INSERT INTO ops.statement_read_reported (queryid, first_reported_at, last_reported_at, reported_daily_blocks, reason, query_text)
SELECT o.queryid, now(), now(),
       GREATEST(1, round(o.blocks / GREATEST(EXTRACT(EPOCH FROM now() - o.stats_reset) / 86400.0, 1.0 / 24)))::bigint,
       'seeded',
       t.query
  FROM (SELECT c.queryid, sum(c.shared_blks_read) AS blocks, max(c.stats_reset) AS stats_reset
          FROM ops.statement_read_counters() c
         WHERE c.shared_blks_read > 131072
         GROUP BY c.queryid) o
  LEFT JOIN ops.statement_query_text(ARRAY(SELECT c.queryid FROM ops.statement_read_counters() c WHERE c.shared_blks_read > 131072)) t
    ON t.queryid = o.queryid
ON CONFLICT (queryid) DO NOTHING;

DO $$
DECLARE
  v_rows int;
  v_rls  boolean;
BEGIN
  SELECT count(*) INTO v_rows FROM ops.statement_read_reported;
  SELECT relrowsecurity INTO v_rls FROM pg_class WHERE oid = 'ops.statement_read_reported'::regclass;
  IF NOT v_rls THEN
    RAISE EXCEPTION 'CA_0710: RLS is off on ops.statement_read_reported';
  END IF;
  IF has_table_privilege('anon', 'ops.statement_read_reported', 'SELECT')
     OR has_table_privilege('authenticated', 'ops.statement_read_reported', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0710: anon or authenticated can read ops.statement_read_reported';
  END IF;
  IF NOT (has_table_privilege('ev_api', 'ops.statement_read_reported', 'SELECT')
          AND has_table_privilege('ev_api', 'ops.statement_read_reported', 'INSERT')
          AND has_table_privilege('ev_api', 'ops.statement_read_reported', 'UPDATE')) THEN
    RAISE EXCEPTION 'CA_0710: ev_api lacks SELECT, INSERT or UPDATE on ops.statement_read_reported';
  END IF;
  -- The first measurement found 66 queries over 1 GiB; the counters only grow until a reset, so far fewer means the
  -- seed read the wrong thing (or the counters were reset, which must be looked at before applying).
  IF v_rows < 30 THEN
    RAISE EXCEPTION 'CA_0710: seeded % queries; the first measurement found 66 over 1 GiB', v_rows;
  END IF;
  RAISE NOTICE 'CA_0710: % queries seeded as already reported', v_rows;
END $$;

COMMIT;
