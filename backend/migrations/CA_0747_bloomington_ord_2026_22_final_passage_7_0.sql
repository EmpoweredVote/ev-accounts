BEGIN;

-- =============================================================================
-- CA_0747: Bloomington Ord 2026-22 final passage (2026-10-14) back to 7-0
-- =============================================================================
-- Created 2026-12-16. Steward slot CA_0747. Author: Chris Andrews.
-- Public data only (essentials.legislative_roll_calls, essentials.legislative_votes).
--
-- THE DEFECT
-- The saved 2026-10-14 minutes (source document 1ab71291-4f39-4fd7-b3ef-a9924d19e154,
-- meetingFiles/17809) print "Ordinance 2026-22 be adopted" twice:
--   7.1 Ordinance 2026-22: "The motion to adopt Ordinance 2026-22 as amended received a
--       roll call vote of Ayes: 7, Nays: 0, Abstain: 0."
--   7.4 Resolution 2026-22: "Daily moved and Zulich seconded that Ordinance 2026-22 be
--       adopted. The motion received a roll call vote of Ayes: 6, Nays: 1 (Asare)" -- a
--       clerk's typo for Resolution 2026-22 (already stored, owner-checked, as 6-1).
-- The weekly reader wrote both copies under one id; the second (6-1) overwrote the
-- first on 2026-11-29 14:04 UTC. The city's legislation feed says 7-0 (the row's own
-- feed_disagreement reads "feed 7-0, minutes 6-1"). Found by a full control scan
-- (scripts/local-record/control-scan.ts); the reader fix in the same PR stops a
-- document that gives one roll call twice from writing either copy.
--
-- WHAT THIS DOES
-- Sets the roll call to what the reader's checks give for the 7.1 sentence:
-- 7-0-0, question_order 0, feed_disagreement NULL; on its nine vote rows
-- yea_count 7, nay_count 0; Asare's row yea, printed "Isak Nti Asare", worked out.
--
-- VALUES THIS OVERWRITES
--   legislative_roll_calls 86fdd899-35cf-4afb-8f07-e44a1fcf7c90
--     (external_vote_id bloomington-2026-10-14-ord-2026-22-final-passage):
--     yes_count 6, no_count 1, question_order 5,
--     feed_disagreement 'feed 7-0, minutes 6-1', updated_at 2026-11-29 14:04:37.613949+00
--   legislative_votes, all nine rows of that roll call: yea_count 6, nay_count 1
--   legislative_votes ba8d8aca-1874-437c-b74c-ea037b2f6ce6 (politician
--     2b280bdf-bf17-48ad-853d-a4f0a854c548, Asare):
--     position 'nay', name_as_printed 'Asare', worked_out false
-- =============================================================================

UPDATE essentials.legislative_roll_calls
   SET yes_count = 7, no_count = 0, question_order = 0, feed_disagreement = NULL, updated_at = now()
 WHERE id = '86fdd899-35cf-4afb-8f07-e44a1fcf7c90'
   AND external_vote_id = 'bloomington-2026-10-14-ord-2026-22-final-passage'
   AND yes_count = 6 AND no_count = 1;

UPDATE essentials.legislative_votes
   SET yea_count = 7, nay_count = 0
 WHERE roll_call_id = '86fdd899-35cf-4afb-8f07-e44a1fcf7c90'
   AND yea_count = 6 AND nay_count = 1;

UPDATE essentials.legislative_votes
   SET position = 'yea', name_as_printed = 'Isak Nti Asare', worked_out = true
 WHERE id = 'ba8d8aca-1874-437c-b74c-ea037b2f6ce6'
   AND roll_call_id = '86fdd899-35cf-4afb-8f07-e44a1fcf7c90'
   AND politician_id = '2b280bdf-bf17-48ad-853d-a4f0a854c548'
   AND position = 'nay';

DO $$
DECLARE
  rc record;
  n_rows int; n_yea int; n_absent int; n_bad_count int; asare text;
BEGIN
  SELECT * INTO rc FROM essentials.legislative_roll_calls WHERE id = '86fdd899-35cf-4afb-8f07-e44a1fcf7c90';
  IF rc.external_vote_id <> 'bloomington-2026-10-14-ord-2026-22-final-passage' OR rc.yes_count <> 7
     OR rc.no_count <> 0 OR rc.abstain_count <> 0 OR rc.question_order <> 0 OR rc.feed_disagreement IS NOT NULL
     OR rc.outcome <> 'passed' OR rc.state <> 'confirmed' OR rc.not_present_count <> 2 THEN
    RAISE EXCEPTION 'CA_0747: roll call not as expected: %', row_to_json(rc);
  END IF;
  SELECT count(*), count(*) FILTER (WHERE position = 'yea'), count(*) FILTER (WHERE position = 'absent'),
         count(*) FILTER (WHERE yea_count <> 7 OR nay_count <> 0)
    INTO n_rows, n_yea, n_absent, n_bad_count
    FROM essentials.legislative_votes WHERE roll_call_id = rc.id;
  IF n_rows <> 9 OR n_yea <> 7 OR n_absent <> 2 OR n_bad_count <> 0 THEN
    RAISE EXCEPTION 'CA_0747: vote rows not as expected: rows %, yea %, absent %, wrong counts %', n_rows, n_yea, n_absent, n_bad_count;
  END IF;
  SELECT position || '/' || name_as_printed || '/' || worked_out INTO asare
    FROM essentials.legislative_votes WHERE id = 'ba8d8aca-1874-437c-b74c-ea037b2f6ce6';
  IF asare IS DISTINCT FROM 'yea/Isak Nti Asare/true' THEN
    RAISE EXCEPTION 'CA_0747: Asare row is %', asare;
  END IF;
END $$;

COMMIT;
