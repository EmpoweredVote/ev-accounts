BEGIN;

-- =============================================================================
-- CA_0748: resolve Bloomington control_failed exception 384fbe54 (2026-10-26)
-- =============================================================================
-- Created 2026-12-16. Steward slot CA_0748. Author: Chris Andrews.
-- Public data only (essentials.local_record_exceptions).
--
-- The 2026-12-16 run's control failed on an owner-checked roll call
-- (bloomington-2026-10-26-res-2026-23-amendment-01) the reader cannot read by
-- design. PR #2291 (merged e9ee8c684, deployed to ev-jobs-legiscan) makes the
-- control skip owner-checked roll calls; a full scan of all 155 confirmed
-- Bloomington meetings then passes (after CA_0747).
--
-- VALUES THIS OVERWRITES
--   local_record_exceptions 384fbe54-4eca-4863-816b-5a54a13d5985:
--     status 'open', resolved_by NULL, resolution NULL,
--     updated_at 2026-12-16 16:36:39.567812+00
-- =============================================================================

UPDATE essentials.local_record_exceptions
   SET status = 'resolved', resolved_by = 'CA_0748',
       resolution = 'Control re-read an owner-checked vote the reader cannot read by design; control now skips owner-checked votes (PR #2291).',
       updated_at = now()
 WHERE id = '384fbe54-4eca-4863-816b-5a54a13d5985'
   AND cause = 'control_failed'
   AND subject = 'control 2026-10-26 f515c948-e1f9-4fad-8a75-49849d065e59'
   AND status = 'open';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.local_record_exceptions
                  WHERE id = '384fbe54-4eca-4863-816b-5a54a13d5985' AND status = 'resolved'
                    AND resolution LIKE 'Control re-read an owner-checked vote%') THEN
    RAISE EXCEPTION 'CA_0748: exception 384fbe54 is not resolved';
  END IF;
END $$;

COMMIT;
