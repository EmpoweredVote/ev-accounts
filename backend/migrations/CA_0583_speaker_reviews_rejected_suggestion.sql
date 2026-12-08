-- CA_0583_speaker_reviews_rejected_suggestion.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07.
--
-- =============================================================================
-- CA_0583: meetings.speaker_reviews.rejected_suggestion
-- =============================================================================
-- WHY: the approved web-review design (on-the-record docs/superpowers/specs/2026-12-05-web-meeting-review-design.md)
-- shows "Suggested: Jane Doe [Accept] [Reject]"; only Accept was built. Tracker EmpoweredVote/on-the-record#325,
-- follow-up 05. A reviewer's Reject must hide that suggestion for that speaker on that meeting, for everyone,
-- survive a reload and be undoable, and "accept all suggestions" must skip it.
--
-- WHAT THIS DOES: adds one nullable text column holding the suggested NAME that was rejected (NULL = nothing
-- rejected). Storing the name rather than a boolean means a later, different suggestion for the same speaker
-- (a re-run writes a new name_suggestions.json) shows again instead of staying hidden.
-- Overwrites nothing: existing rows get NULL. No grant or RLS change: CA_0538 made the table server-only
-- (RLS on, no policies, anon/authenticated revoked), and a new column inherits that.
-- Idempotent: ADD COLUMN IF NOT EXISTS; a re-run changes nothing and the gate passes.
--
-- ORDER: apply BEFORE the ev-accounts API change that reads the column deploys (the review GET selects it).
-- The column is harmless to the code running today.
--
-- GATE: after — the column exists as nullable text, RLS is still on, anon/authenticated still hold no
-- privilege on the table, and the row count is unchanged.

BEGIN;

CREATE TEMP TABLE ca0583_before ON COMMIT DROP AS
  SELECT count(*) AS n FROM meetings.speaker_reviews;

ALTER TABLE meetings.speaker_reviews ADD COLUMN IF NOT EXISTS rejected_suggestion text;

COMMENT ON COLUMN meetings.speaker_reviews.rejected_suggestion IS
  'Suggested name (name_suggestions.json prefill_name) a reviewer rejected for this speaker; NULL = none. '
  'The suggestion is hidden while it equals this value. Not a proposal: writing it leaves status alone. CA_0583.';

DO $$
DECLARE
  v_type     text;
  v_nullable text;
  v_before   bigint;
  v_n        bigint;
BEGIN
  SELECT data_type, is_nullable INTO v_type, v_nullable
    FROM information_schema.columns
   WHERE table_schema = 'meetings' AND table_name = 'speaker_reviews' AND column_name = 'rejected_suggestion';
  IF v_type IS DISTINCT FROM 'text' OR v_nullable IS DISTINCT FROM 'YES' THEN
    RAISE EXCEPTION 'CA_0583: rejected_suggestion is % (nullable %), expected nullable text', v_type, v_nullable;
  END IF;

  IF NOT (SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
           WHERE s.nspname = 'meetings' AND c.relname = 'speaker_reviews') THEN
    RAISE EXCEPTION 'CA_0583: RLS is off on meetings.speaker_reviews';
  END IF;

  IF has_table_privilege('anon', 'meetings.speaker_reviews', 'SELECT')
     OR has_table_privilege('authenticated', 'meetings.speaker_reviews', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0583: anon or authenticated can read meetings.speaker_reviews';
  END IF;

  SELECT n INTO v_before FROM ca0583_before;
  SELECT count(*) INTO v_n FROM meetings.speaker_reviews;
  IF v_n <> v_before THEN
    RAISE EXCEPTION 'CA_0583: row count changed (% -> %)', v_before, v_n;
  END IF;

  RAISE NOTICE 'CA_0583: rejected_suggestion present; % rows, count unchanged', v_n;
END $$;

COMMIT;
