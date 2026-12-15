-- CA_0742_vq_consensus_candidate_quests.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-14 (#1614).
-- APPLIED to prod 2026-12-14 (apply-migration-file.mjs, after Chris's yes: db:apply-public's text check refused the word
-- EXECUTE from the GRANT). Post-verify passed: agrees with the independent query on the live rows. anon call: HTTP 401.
--
-- =============================================================================
-- validation_quests.consensus_candidate_quests(p_min_submissions): the quests a consensus pass can change
-- =============================================================================
-- WHY: EmpoweredVote/ev-accounts#1614. The 5-minute vq-consensus pass (backend/src/vq/jobs/consensusBatchJob.ts)
-- read every active quest (222 on 2026-12-14) and then made 2-3 sequential PostgREST calls per quest to learn
-- that none could resolve: ~467 round trips and ~22 s per pass, 288 passes a day, all a no-op. The submission count
-- has to be computed in the database because PostgREST cannot do it here: validation_quests has no foreign keys
-- (so no embedded count) and the API refuses aggregate functions (PGRST123).
--
-- WHAT: one read-only function. It returns the active and under_review quests for which the old per-quest loop
-- could do anything, and no others:
--   (a) at least p_min_submissions submissions with a normalized_answer. computeConsensus only counts submissions
--       with an answer (buildConsensusInput drops NULLs) and credibility >= 40, and returns 'pending' with no
--       write below CONSENSUS_THRESHOLDS.LOW.min_submissions (4). Counting answered rows without the credibility
--       test is a superset of the eligible count, so the filter can only let extra quests through, never drop one
--       the algorithm would have resolved, flagged or logged.
--   (b) OR a consensus_records row with finalized_at IS NULL: a quest in its 48-hour contestation window, or one
--       waiting to be finalized, must run whatever its submission count.
-- A quest outside both sets could only reach 'pending' (no write) or 'skipped' (already finalized) in the old loop.
-- The caller passes the threshold, so CONSENSUS_THRESHOLDS stays the one source of the number.
--
-- SECURITY INVOKER: it reads with the caller's rights. Only service_role (the engine's supabaseService) may call it.
-- OVERWRITES: nothing (new function only).
-- IO: validation_quests is small (223 quests, 30 submissions, 2 consensus records on 2026-12-14). Each quest's
--     count reads idx_submissions_quest_id; the record test reads consensus_records_quest_id_key.
-- TEST: src/vq/jobs/consensusCandidates.db.test.ts runs this file's statements inside a rolled-back transaction and
--       checks the result against the old loop's decision for quests below, at and above the threshold.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION validation_quests.consensus_candidate_quests(p_min_submissions integer)
RETURNS SETOF validation_quests.verification_quests
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT q.*
    FROM validation_quests.verification_quests q
   WHERE q.status IN ('active', 'under_review')
     AND (
           (SELECT count(*)
              FROM validation_quests.verification_submissions s
             WHERE s.quest_id = q.id
               AND s.normalized_answer IS NOT NULL) >= p_min_submissions
        OR EXISTS (SELECT 1
                     FROM validation_quests.consensus_records c
                    WHERE c.quest_id = q.id
                      AND c.finalized_at IS NULL)
         );
$$;

COMMENT ON FUNCTION validation_quests.consensus_candidate_quests(integer) IS
  'Active and under_review quests a vq-consensus pass can change: at least p_min_submissions answered submissions, '
  'or a consensus record not yet finalized. Called by runConsensusPass (consensusBatchJob.ts) with '
  'CONSENSUS_THRESHOLDS.LOW.min_submissions. EmpoweredVote/ev-accounts#1614.';

REVOKE ALL ON FUNCTION validation_quests.consensus_candidate_quests(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION validation_quests.consensus_candidate_quests(integer) TO service_role;

-- Post-verify: the function exists, only service_role may call it, and on the live rows it returns no quest outside
-- the two sets (a query written independently of the function body, so a wrong body cannot agree with itself).
DO $$
DECLARE
  v_fn regprocedure := 'validation_quests.consensus_candidate_quests(integer)'::regprocedure;
  v_extra int;
  v_missing int;
BEGIN
  IF has_function_privilege('anon', v_fn, 'EXECUTE') OR has_function_privilege('authenticated', v_fn, 'EXECUTE') THEN
    RAISE EXCEPTION 'consensus_candidate_quests is executable by anon or authenticated';
  END IF;
  IF NOT has_function_privilege('service_role', v_fn, 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role cannot execute consensus_candidate_quests';
  END IF;

  WITH expected AS (
    SELECT q.id
      FROM validation_quests.verification_quests q
      LEFT JOIN (SELECT quest_id, count(*) AS n
                   FROM validation_quests.verification_submissions
                  WHERE normalized_answer IS NOT NULL
                  GROUP BY quest_id) s ON s.quest_id = q.id
      LEFT JOIN validation_quests.consensus_records c ON c.quest_id = q.id
     WHERE q.status IN ('active', 'under_review')
       AND (coalesce(s.n, 0) >= 4 OR (c.id IS NOT NULL AND c.finalized_at IS NULL))
  ), got AS (
    SELECT id FROM validation_quests.consensus_candidate_quests(4)
  )
  SELECT (SELECT count(*) FROM got WHERE id NOT IN (SELECT id FROM expected)),
         (SELECT count(*) FROM expected WHERE id NOT IN (SELECT id FROM got))
    INTO v_extra, v_missing;

  IF v_extra <> 0 OR v_missing <> 0 THEN
    RAISE EXCEPTION 'consensus_candidate_quests(4) disagrees with the independent query: % extra, % missing',
      v_extra, v_missing;
  END IF;
  RAISE NOTICE 'consensus_candidate_quests(4): agrees with the independent query on the live rows';
END $$;

COMMIT;
