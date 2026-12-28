-- CA_0797: Season 3 draft, border security and fossil fuels: hand-checked quotes are recorded as "quote checked".
--
-- Chris Andrews, 2026-12-27: "I'd rather we just say quote checked", and yes to the other topics. Last of three (abortion, then three topics).
-- 10 rows in inform.politician_context_evidence when written; all hold real words already.
--
-- Old values: batch_id was 'human-review-' followed by the same review id, so the prefix swap undoes it.
-- Idempotent; refuses a season that is no longer a draft.

BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.seasons WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft';
  IF n <> 1 THEN RAISE EXCEPTION 'pre-flight: Season 3 is no longer a draft'; END IF;
  SELECT count(*) INTO n FROM inform.politician_context_evidence
   WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id IN ('407614a8-ba2c-4145-8224-233655e6ac3f', 'a22215c3-6693-4bc2-b248-01aebba14570') AND (batch_id LIKE 'human-review-%' OR batch_id LIKE 'quote-checked-%');
  IF n < 10 THEN RAISE EXCEPTION 'pre-flight: expected at least 10 hand-checked rows, found %', n; END IF;
END $$;

UPDATE inform.politician_context_evidence
   SET batch_id = 'quote-checked-' || substr(batch_id, length('human-review-') + 1)
 WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id IN ('407614a8-ba2c-4145-8224-233655e6ac3f', 'a22215c3-6693-4bc2-b248-01aebba14570') AND batch_id LIKE 'human-review-%';

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.politician_context_evidence
   WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id IN ('407614a8-ba2c-4145-8224-233655e6ac3f', 'a22215c3-6693-4bc2-b248-01aebba14570') AND (batch_id LIKE 'human-review-%' OR snippet = '[Human verified during review]');
  IF n <> 0 THEN RAISE EXCEPTION 'post-verify: % rows still carry the old label', n; END IF;
END $$;

COMMIT;
