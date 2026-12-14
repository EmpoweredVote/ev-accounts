BEGIN;

-- =============================================================================
-- CA_0743: signed-in callers can no longer read draft-season rows of
--          inform.season_questions
-- =============================================================================
-- Created 2026-12-14. Steward slot CA_0743. Author: Chris Andrews.
-- Follow-up to finding D4-01 of the 2026-12 security audit (ev-cto,
-- reports/security-audit-2026-12/04-database.md) and to CA_0439.
--
-- THE BUG
-- CA_0371 gave `authenticated` a read policy of `USING (true)` on this table, so
-- the invoker view inform.compass_topics_promoted keeps working for signed-in
-- users. `inform` is a schema the Supabase data API serves, so any signed-in
-- user could also read the table directly, draft season included: which topics,
-- at which pinned revision, in which order, before the season opens. Measured
-- 2026-12-14: 60 draft rows, 60 open, 44 closed. `anon` holds no grant.
-- The new nightly check scripts/check-season-row-exposure.mjs found it on its
-- first run; CA_0439 had fixed the same shape on two other tables.
--
-- WHAT THIS DOES
-- Narrows the policy from `true` to
-- `season_id IN (SELECT inform.published_season_ids())`, the function CA_0439
-- added (ids of every season whose status is not 'draft'; SECURITY DEFINER,
-- search_path '', and `authenticated` may already call it).
--
-- VALUES THIS OVERWRITES (recorded because there is no history table)
--   policy season_questions_read_authenticated ON inform.season_questions
--     FOR SELECT TO authenticated   USING (true)      <- before (CA_0371)
-- To undo: ALTER POLICY season_questions_read_authenticated
--          ON inform.season_questions USING (true);
--
-- WHO IS AFFECTED
-- Nobody who should be.
-- * The one signed-in reader is inform.compass_topics_promoted, a
--   security_invoker view that already joins `s.status = 'open'`. Open is a
--   published status, so the view returns the same rows. The post-verify counts
--   them as `authenticated` before and after and requires them equal.
-- * No browser read of season_questions appears in pg_stat_statements since its
--   reset on 2026-12-08 (control: the same query finds 692 signed-in reads of
--   civic_spaces.connected_profiles over the same window).
-- * ev_api, service_role and postgres bypass row security; the admin season
--   functions are SECURITY DEFINER owned by postgres. All unchanged.
-- season_id is NOT NULL, so no row falls outside the predicate.
-- =============================================================================

-- What a signed-in caller sees through the view BEFORE the change.
-- Held in a transaction-local setting: `authenticated` cannot write a table.
SET LOCAL ROLE authenticated;
SELECT set_config('ca0743.promoted_before',
                  (SELECT count(*) FROM inform.compass_topics_promoted)::text, true);
RESET ROLE;

ALTER POLICY season_questions_read_authenticated ON inform.season_questions
  USING (season_id IN (SELECT inform.published_season_ids()));

-- -----------------------------------------------------------------------------
-- Post-verify. Measures what `authenticated` can actually see, not the policy text.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  draft_ids     uuid[];
  total_rows    bigint;
  draft_rows    bigint;
  seen_draft    bigint;
  seen_pub      bigint;
  promoted_was  bigint;
  promoted_now  bigint;
  n_true        int;
BEGIN
  SELECT coalesce(array_agg(id), '{}') INTO draft_ids FROM inform.seasons WHERE status = 'draft';
  SELECT count(*), count(*) FILTER (WHERE season_id = ANY (draft_ids))
    INTO total_rows, draft_rows FROM inform.season_questions;

  IF total_rows - draft_rows = 0 THEN
    RAISE EXCEPTION 'CA_0743: no published season rows exist, so "published rows stay visible" cannot be tested';
  END IF;

  SELECT count(*) INTO n_true FROM pg_policies
   WHERE schemaname = 'inform' AND tablename = 'season_questions'
     AND roles && ARRAY['anon', 'authenticated', 'public']::name[]
     AND regexp_replace(coalesce(qual, ''), '[\s()]', '', 'g') = 'true';
  IF n_true <> 0 THEN
    RAISE EXCEPTION 'CA_0743: % always-true read policy(ies) remain on inform.season_questions', n_true;
  END IF;

  SET LOCAL ROLE authenticated;
  SELECT count(*) FILTER (WHERE season_id = ANY (draft_ids)),
         count(*) FILTER (WHERE NOT (season_id = ANY (draft_ids)))
    INTO seen_draft, seen_pub FROM inform.season_questions;
  SELECT count(*) INTO promoted_now FROM inform.compass_topics_promoted;
  RESET ROLE;

  promoted_was := current_setting('ca0743.promoted_before')::bigint;

  IF seen_draft <> 0 THEN
    RAISE EXCEPTION 'CA_0743: authenticated still sees % draft row(s)', seen_draft;
  END IF;
  IF seen_pub <> total_rows - draft_rows THEN
    RAISE EXCEPTION 'CA_0743: authenticated lost published rows (% of %)', seen_pub, total_rows - draft_rows;
  END IF;
  IF promoted_now <> promoted_was OR promoted_now = 0 THEN
    RAISE EXCEPTION 'CA_0743: compass_topics_promoted as authenticated went from % to % rows', promoted_was, promoted_now;
  END IF;

  RAISE NOTICE 'CA_0743: authenticated sees 0 of % draft rows and % of % published rows; compass_topics_promoted % -> % rows',
    draft_rows, seen_pub, total_rows - draft_rows, promoted_was, promoted_now;
END $$;

COMMIT;
