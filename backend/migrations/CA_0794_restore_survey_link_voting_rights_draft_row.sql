-- CA_0794: put the survey link back on Christy Peterson's voting-rights row in the Season 3 draft.
--
-- `stance sourcing` (BALLOTPEDIA_ONLY) was red on master from 2026-12-27 02:56 UTC on this one row, identity
-- 95ee7e6c-31ba-4439-8ed8-b4826fb21aa1:d1792200-1d3b-4955-a0b7-0e6980d7a7b2:7b3a066c-815d-43b2-a6a0-6a3029778075.
-- The row held the survey link until the summary write of batch vr-older-19 (2026-12-27 02:55 UTC) replaced it with
-- the plain page its stored finding carries. PR #2693 stops summary-write doing that again.
--
-- The placement rests on a Candidate Connection survey answer, which may seat alone when the source links the
-- survey section (ruling stage5.candidate-connection, confirmed for this row 2026-10-29). Only `sources` changes;
-- the chair, the reasoning and summary_sha256 stay as they are.
--
-- Old value, recorded here because the UPDATE overwrites it: sources = '{https://ballotpedia.org/Christy_Peterson}'.
-- The restored value is the one saved in that batch's old-context.jsonl.
-- Guarded on the exact arrays and on the season still being a draft: idempotent, and it refuses an edited row.

BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.seasons WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft';
  IF n <> 1 THEN RAISE EXCEPTION 'pre-flight: Season 3 is no longer a draft'; END IF;
  SELECT count(*) INTO n FROM inform.politician_context
   WHERE politician_id = '95ee7e6c-31ba-4439-8ed8-b4826fb21aa1'
     AND topic_id      = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2'
     AND season_id     = '7b3a066c-815d-43b2-a6a0-6a3029778075'
     AND sources IN (ARRAY['https://ballotpedia.org/Christy_Peterson'],
                     ARRAY['https://ballotpedia.org/Christy_Peterson#Campaign_themes']);
  IF n <> 1 THEN RAISE EXCEPTION 'pre-flight: expected the voting-rights context row as authored, found % rows', n; END IF;
END $$;

UPDATE inform.politician_context
   SET sources = ARRAY['https://ballotpedia.org/Christy_Peterson#Campaign_themes'], updated_at = now()
   WHERE politician_id = '95ee7e6c-31ba-4439-8ed8-b4826fb21aa1'
     AND topic_id      = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2'
     AND season_id     = '7b3a066c-815d-43b2-a6a0-6a3029778075'
     AND sources = ARRAY['https://ballotpedia.org/Christy_Peterson'];

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.politician_context
   WHERE politician_id = '95ee7e6c-31ba-4439-8ed8-b4826fb21aa1'
     AND topic_id      = 'd1792200-1d3b-4955-a0b7-0e6980d7a7b2'
     AND season_id     = '7b3a066c-815d-43b2-a6a0-6a3029778075'
     AND sources = ARRAY['https://ballotpedia.org/Christy_Peterson#Campaign_themes'];
  IF n <> 1 THEN RAISE EXCEPTION 'post-verify: expected the row to hold the survey link, found %', n; END IF;
END $$;

COMMIT;
