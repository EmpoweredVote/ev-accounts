-- CA_0580_speaker_reviews_learn_voice_default_false.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-07.
--
-- =============================================================================
-- CA_0580: meetings.speaker_reviews.learn_voice defaults to false
-- =============================================================================
-- WHY: decision (Chris, 2026-12-08), tracker EmpoweredVote/on-the-record#325 — teaching the system a voice is
-- always a deliberate click. CA_0538 created the column as `boolean NOT NULL DEFAULT true`, so every row the web
-- review created without naming learn_voice came in switched on.
--
-- OLD VALUE (overwritten here): column default `true` (CA_0538_meeting_review.sql line 19), read from
-- information_schema.columns on prod 2026-12-07: column_default = 'true'.
--
-- WHAT THIS DOES: changes the column DEFAULT only. Existing rows are NOT touched: the 26 rows with learn_voice on
-- (all approved, all on meeting 5a7618f8-2acb-41a2-a553-aaa1baecead0, 2026-12-03-house-floor) were switched on by
-- Chris on purpose. The API (reviewStore.proposeChange) also writes learn_voice = false explicitly on a new row,
-- so it does not depend on this default; this file covers any other writer.
-- Idempotent: a re-run sets the same default and the gate passes.
--
-- GATE: after — the column default is false, and the number of rows with learn_voice on is unchanged.

BEGIN;

CREATE TEMP TABLE ca0580_before ON COMMIT DROP AS
  SELECT count(*) FILTER (WHERE learn_voice) AS on_rows,
         count(*) FILTER (WHERE learn_voice AND status = 'approved') AS approved_on_rows
    FROM meetings.speaker_reviews;

ALTER TABLE meetings.speaker_reviews ALTER COLUMN learn_voice SET DEFAULT false;

DO $$
DECLARE
  v_default text;
  v_before  record;
  v_on      bigint;
  v_appr_on bigint;
BEGIN
  SELECT column_default INTO v_default
    FROM information_schema.columns
   WHERE table_schema = 'meetings' AND table_name = 'speaker_reviews' AND column_name = 'learn_voice';
  IF v_default IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'CA_0580: learn_voice default is %, expected false', v_default;
  END IF;

  SELECT * INTO v_before FROM ca0580_before;
  SELECT count(*) FILTER (WHERE learn_voice),
         count(*) FILTER (WHERE learn_voice AND status = 'approved')
    INTO v_on, v_appr_on
    FROM meetings.speaker_reviews;
  IF v_on <> v_before.on_rows OR v_appr_on <> v_before.approved_on_rows THEN
    RAISE EXCEPTION 'CA_0580: learn_voice rows changed (on % -> %, approved on % -> %)',
      v_before.on_rows, v_on, v_before.approved_on_rows, v_appr_on;
  END IF;

  RAISE NOTICE 'CA_0580: default false; % rows on (% approved), unchanged', v_on, v_appr_on;
END $$;

COMMIT;
