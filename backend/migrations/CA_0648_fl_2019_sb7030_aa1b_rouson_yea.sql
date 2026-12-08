-- CA_0648_fl_2019_sb7030_aa1b_rouson_yea.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x FL
-- follow-ups item 2, combined follow-ups run, worker B1).
--
-- =============================================================================
-- CA_0648: FL 2019 CS/CS/SB 7030, Senate amendment AA1B - 649504 (2019-04-17, ocd-vote/807da114): Darryl Rouson voted Yea
-- =============================================================================
-- WHY: the Open States dump lists six senators twice on this roll call (Rodriguez, Rouson, Stewart, Taddeo, Thurston, Torres:
-- once "yes", once "not voting"); the planner keeps the first listing, so Rouson (the only one of the six we hold) was stored
-- "not voting". The Senate's own vote record, https://www.flsenate.gov/Session/Bill/2019/7030/Vote/SenateVote_s07030c2014.PDF
-- (Sequence 14, 04/17/2019 11:43 AM, Yeas 16 Nays 22 Not Voting 2; copy sha256 9d4f36857e209807… in
-- .planning/research/bill-history/followups/fl/pages/), prints "Y Rouson-19". LegiScan 846402 agrees (disk-gaps W2).
-- OLD VALUES: essentials.legislative_votes id ef762caa-01b4-4c1e-927d-c47f65c9e339 (politician 4865aa8c Darryl Ervin
--   Rouson, source openstates): position 'not_voting'. Rollback: set it back.
-- ⚠ A full Open States re-load of FL 2019 would write 'not_voting' back (first listing wins); --only-people never touches it.
-- GATE: PRE — the row is Rouson's on this roll call, 'not_voting' or already 'yea'. POST — 'yea'.

BEGIN;

DO $$
DECLARE v_pos text;
BEGIN
  SELECT position INTO v_pos FROM essentials.legislative_votes
   WHERE id = 'ef762caa-01b4-4c1e-927d-c47f65c9e339' AND politician_id = '4865aa8c-9633-4076-bf9f-0fc46a10a3a4'
     AND external_vote_id = 'ocd-vote/807da114-a825-4e2c-9c22-965735763f89' AND source = 'openstates';
  IF v_pos IS NULL OR v_pos NOT IN ('not_voting', 'yea') THEN RAISE EXCEPTION 'CA_0648 PRE: Rouson row is %', coalesce(v_pos, 'missing'); END IF;
END $$;

UPDATE essentials.legislative_votes SET position = 'yea'
 WHERE id = 'ef762caa-01b4-4c1e-927d-c47f65c9e339' AND politician_id = '4865aa8c-9633-4076-bf9f-0fc46a10a3a4'
   AND external_vote_id = 'ocd-vote/807da114-a825-4e2c-9c22-965735763f89' AND source = 'openstates' AND position = 'not_voting';

DO $$
DECLARE v_pos text;
BEGIN
  SELECT position INTO v_pos FROM essentials.legislative_votes WHERE id = 'ef762caa-01b4-4c1e-927d-c47f65c9e339';
  IF v_pos IS DISTINCT FROM 'yea' THEN RAISE EXCEPTION 'CA_0648 POST: Rouson row is %', coalesce(v_pos, 'missing'); END IF;
  RAISE NOTICE 'CA_0648 OK: Rouson yea on SB 7030 AA1B (2019-04-17)';
END $$;

COMMIT;
