BEGIN;

-- =============================================================================
-- CA_0439: signed-out and signed-in callers can no longer read draft-season rows
--          of inform.politician_answers and inform.politician_context
-- =============================================================================
-- Created 2026-11-28. Steward slot CA_0439. Author: Chris Andrews.
-- Finding D4-01 of the 2026-12 security audit (ev-cto,
-- reports/security-audit-2026-12/04-database.md).
--
-- THE BUG
-- Both tables carry a read policy of `true` for `anon` and `authenticated`, and
-- `inform` is a schema the Supabase data API serves. So anyone holding the
-- publishable key (it is in every EV web page) could read draft-season research
-- straight from PostgREST, skipping the API. Measured 2026-11-28: one GET as a
-- signed-out caller, filtered to the draft season, returned rows with
-- `content-range: 0-1/4824`. The tables held 4,871 draft rows each.
--
-- The API never leaked them: every reader in backend/src excludes draft with
-- SEASON_IS_PUBLISHED (`s.status <> 'draft'`, src/lib/seasonService.ts) or is
-- marked `@draft-reads: ADMIN-ONLY`, and draftSeasonWrites.test.ts scans for an
-- unguarded one. That guard lives in the API. The database had none.
--
-- WHAT THIS DOES
-- 1. Adds inform.published_season_ids(): the ids of every season whose status
--    is not 'draft'. Same predicate as SEASON_IS_PUBLISHED.
-- 2. Narrows the two read policies from `true` to
--    `season_id IN (SELECT inform.published_season_ids())`.
--
-- WHY A FUNCTION, AND WHY SECURITY DEFINER
-- A policy's subquery runs with the CALLER's rights. `anon` holds no SELECT on
-- inform.seasons, so a plain `EXISTS (SELECT 1 FROM inform.seasons ...)` in the
-- policy would raise 42501 for every signed-out read of published rows. The
-- function reads seasons with its owner's rights and returns ids only: no name,
-- no note, no dates, and never a draft id. search_path is pinned to ''.
-- It is uncorrelated, so the planner evaluates it once per query, not per row.
--
-- VALUES THIS OVERWRITES (recorded because there is no history table)
--   policy "politician_answers: public read" ON inform.politician_answers
--     FOR SELECT TO anon, authenticated   USING (true)     <- before
--   policy "politician_context: public read" ON inform.politician_context
--     FOR SELECT TO anon, authenticated   USING (true)     <- before
-- To undo: ALTER POLICY ... USING (true) on both, then DROP FUNCTION
-- inform.published_season_ids().
--
-- WHO IS AFFECTED
-- Nobody who should be. Surveyed 2026-11-28: no front end and no file in
-- backend/src reads either table through a Supabase client (grep for
-- `.from('politician_answers'|'politician_context')`; the same grep finds 235
-- `.from(` calls in backend/src, so it can see one). The API reads both tables
-- over the `ev_api` connection, which bypasses row security, so admin and
-- pre-staging reads of a draft season are unchanged. The invoker view
-- inform.politician_answers_effective now hides draft rows from `authenticated`
-- callers too, which is the intent.
--
-- season_id is NOT NULL on both tables, so no row falls outside the predicate.
--
-- ⚠ This adds one SECURITY DEFINER function that `anon` may execute in an
-- exposed schema. Supabase's advisor will count it (lint 0028 goes 11 -> 12).
-- That is deliberate: it is the narrowest way to let the policy ask the
-- question.
-- =============================================================================

CREATE OR REPLACE FUNCTION inform.published_season_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.id FROM inform.seasons s WHERE s.status <> 'draft'
$$;

COMMENT ON FUNCTION inform.published_season_ids() IS
  'Ids of every season that is not a draft. Used by the read policies on inform.politician_answers and inform.politician_context (CA_0439). SECURITY DEFINER because anon cannot read inform.seasons. Returns ids only.';

REVOKE ALL ON FUNCTION inform.published_season_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION inform.published_season_ids() TO anon, authenticated;

ALTER POLICY "politician_answers: public read" ON inform.politician_answers
  USING (season_id IN (SELECT inform.published_season_ids()));

ALTER POLICY "politician_context: public read" ON inform.politician_context
  USING (season_id IN (SELECT inform.published_season_ids()));

-- -----------------------------------------------------------------------------
-- Post-verify. Measures what each caller can actually see, not the policy text.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  draft_ids      uuid[];
  published_ids  uuid[];
  total_a        bigint;
  total_c        bigint;
  draft_a        bigint;
  draft_c        bigint;
  r              text;
  seen_draft_a   bigint;
  seen_draft_c   bigint;
  seen_pub_a     bigint;
  seen_pub_c     bigint;
  n_true         int;
BEGIN
  SELECT coalesce(array_agg(id), '{}') INTO draft_ids     FROM inform.seasons WHERE status =  'draft';
  SELECT coalesce(array_agg(id), '{}') INTO published_ids FROM inform.seasons WHERE status <> 'draft';

  -- As the migration's own role (bypasses row security): what is really there.
  SELECT count(*), count(*) FILTER (WHERE season_id = ANY (draft_ids)) INTO total_a, draft_a FROM inform.politician_answers;
  SELECT count(*), count(*) FILTER (WHERE season_id = ANY (draft_ids)) INTO total_c, draft_c FROM inform.politician_context;

  IF cardinality(published_ids) = 0 THEN
    RAISE EXCEPTION 'CA_0439: no published season exists, so "published rows stay visible" cannot be tested';
  END IF;

  -- No always-true read policy may remain on either table for these roles.
  SELECT count(*) INTO n_true FROM pg_policies
   WHERE schemaname = 'inform' AND tablename IN ('politician_answers', 'politician_context')
     AND roles && ARRAY['anon', 'authenticated', 'public']::name[]
     AND regexp_replace(coalesce(qual, ''), '[\s()]', '', 'g') = 'true';
  IF n_true <> 0 THEN
    RAISE EXCEPTION 'CA_0439: % always-true read policy(ies) remain on the two tables', n_true;
  END IF;

  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET LOCAL ROLE %I', r);
    SELECT count(*) FILTER (WHERE season_id = ANY (draft_ids)),
           count(*) FILTER (WHERE season_id = ANY (published_ids))
      INTO seen_draft_a, seen_pub_a FROM inform.politician_answers;
    SELECT count(*) FILTER (WHERE season_id = ANY (draft_ids)),
           count(*) FILTER (WHERE season_id = ANY (published_ids))
      INTO seen_draft_c, seen_pub_c FROM inform.politician_context;
    RESET ROLE;

    IF seen_draft_a <> 0 OR seen_draft_c <> 0 THEN
      RAISE EXCEPTION 'CA_0439: role % still sees draft rows (answers %, context %)', r, seen_draft_a, seen_draft_c;
    END IF;
    IF seen_pub_a <> total_a - draft_a OR seen_pub_c <> total_c - draft_c THEN
      RAISE EXCEPTION 'CA_0439: role % lost published rows (answers % of %, context % of %)',
        r, seen_pub_a, total_a - draft_a, seen_pub_c, total_c - draft_c;
    END IF;
    RAISE NOTICE 'CA_0439: role % sees 0 draft rows; published answers % of %, context % of %',
      r, seen_pub_a, total_a - draft_a, seen_pub_c, total_c - draft_c;
  END LOOP;

  RAISE NOTICE 'CA_0439: draft rows now hidden: answers %, context % (draft seasons: %)',
    draft_a, draft_c, cardinality(draft_ids);
END $$;

COMMIT;
