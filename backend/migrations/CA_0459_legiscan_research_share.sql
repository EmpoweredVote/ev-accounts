BEGIN;

-- =============================================================================
-- CA_0459: one counted gate for every LegiScan call, with a research share (bill-history task 0.2)
-- =============================================================================
-- Created 2026-12-04 with Chris Andrews. Steward slot CA_0459. Adds a column and a function; overwrites no
-- stored value (existing rows get research_queries = 0).
-- Why: in November 2026 LegiScan counted 10,015 queries on the shared key while
--   essentials.legiscan_query_counter (1901) held 8,137. Research scripts called the API directly and never
--   counted: TN voting-rights text fetches 1,134, gun-policy text fetches >= 650 (measured from their logs and
--   output files). The weekly ev-jobs-legiscan run then failed on 2026-11-22 and 2026-11-29 in every state.
-- What: essentials.legiscan_take_query(p_research) reserves one query BEFORE the call, in one statement, and
--   returns NULL when the call must not be made:
--     - everyone stops at 9,900 (the 10,000 monthly cap less a 100 margin, as client.ts has always done);
--     - research callers also stop at 1,500 of their own in a month (research_queries).
--   Production (ev-jobs-legiscan, federal-votes) declares itself in code; every other caller is research.
-- Callers: backend/src/lib/legiscan/client.ts, backend/scripts/lib/legiscan_counted.py,
--   .planning/research/legiscan-cache/fetch.py (local).
-- Month is UTC 'YYYY-MM', the same as client.ts currentMonth().

ALTER TABLE essentials.legiscan_query_counter
  ADD COLUMN IF NOT EXISTS research_queries integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION essentials.legiscan_take_query(p_research boolean)
RETURNS TABLE (queries integer, research_queries integer)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  INSERT INTO essentials.legiscan_query_counter AS c (month, queries, research_queries)
  VALUES (to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM'), 1, CASE WHEN p_research THEN 1 ELSE 0 END)
  ON CONFLICT (month) DO UPDATE
     SET queries = c.queries + 1,
         research_queries = c.research_queries + CASE WHEN p_research THEN 1 ELSE 0 END
   WHERE c.queries < 9900
     AND (NOT p_research OR c.research_queries < 1500)
  RETURNING c.queries, c.research_queries;
$$;

COMMENT ON FUNCTION essentials.legiscan_take_query(boolean) IS
  'Reserve one LegiScan query before making it (CA_0459). No row back = refused: 9,900 a month for all, 1,500 for research.';

-- Functions are executable by PUBLIC by default; only the backend role may spend queries.
REVOKE ALL ON FUNCTION essentials.legiscan_take_query(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION essentials.legiscan_take_query(boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION essentials.legiscan_take_query(boolean) TO ev_api;

DO $$
DECLARE v int;
BEGIN
  SELECT count(*) INTO v FROM information_schema.columns
   WHERE table_schema = 'essentials' AND table_name = 'legiscan_query_counter' AND column_name = 'research_queries';
  IF v <> 1 THEN RAISE EXCEPTION 'CA_0459: research_queries column missing'; END IF;
  IF has_function_privilege('anon', 'essentials.legiscan_take_query(boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'CA_0459: anon can execute legiscan_take_query';
  END IF;
  IF NOT has_function_privilege('ev_api', 'essentials.legiscan_take_query(boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'CA_0459: ev_api cannot execute legiscan_take_query';
  END IF;
END $$;

COMMIT;
