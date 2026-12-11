-- CA_0728_va_hb2129_2017_legiscan_copy_568821.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 4, C5b).
--
-- =====================================================================================================================
-- CA_0728: delete 5 LegiScan member votes in VA 2017 HB 2129 that repeat the same member's vote on LIS's one record of it
-- =====================================================================================================================
-- WHY (todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md; Chris's ruling of 2026-12-10 on copies, rule 12):
-- LIS lists ONE vote for HB 2129 on 2017-01-19, the House General Laws subcommittee #4 vote H1104V0030 "Subcommittee failed
-- to recommend reporting (2-Y 5-N)" (YEAS McQuinn, Aird; NAYS Hodges, Wright, Knight, Bell, Leftwich):
--   https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H1104V0030+HB2129 (sha256 780bde73..., re-read 2026-12-10)
--   https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+sum+HB2129 (bill history: one vote that day; sha256 b75f0e55...)
-- LegiScan (VA 2017, session 1261) holds two records of it: 569333 (LIS's text and names) and 568821 ("recommends reporting
-- with substitute (5-Y 2-N)", every position inverted). CA_0726 set 568821's positions, tally and result to LIS's, so the
-- two now carry the same names and values and the 5 held members (Bell and Knight have no stored row) hold that one vote
-- twice. Same rule as CA_0664, CA_0707 and CA_0724: a copy row is deleted only where the same member holds a row, with the
-- same position, on the kept roll call 569333 (here: all 5).
--   copy roll call -> kept roll call   bill  date  rows deleted
-- VA 2017 Regular (LegiScan 1261), session 9d705aa3-2783-4e59-82dc-677131a466e8: 5 rows
--   legiscan-568821 -> legiscan-569333  HB2129  2017-01-19  5 rows
--
-- The copy is also listed in data/bill-history/roll-call-copies.tsv (decision copy), so the supplement (listed_copy) and the
-- weekly job (weeklyGuard.ts) never write it again. CA_0726's 8 legiscan-corrections.tsv rows for 568821 (7 member, 1 tally)
-- are removed in the same PR: the disk planner (planDiskSession with copies) skips a listed copy before it reads its
-- corrections, and would then refuse them as "match nothing in the dataset" (watched: plancheck-before.log in the work folder).
-- The removed rows (kind session roll_call bill date people_id name legiscan_vote official_vote; url ...171+vot+H1104V0030+HB2129):
--   member 1261 568821 HB2129 2017-01-19   760 Thomas Wright   Yea -> Nay  |  member ... 13731 Keith Hodges  Yea -> Nay
--   member 1261 568821 HB2129 2017-01-19   889 Richard Bell    Yea -> Nay  |  member ... 16092 James Leftwich Yea -> Nay
--   member 1261 568821 HB2129 2017-01-19  1465 Delores McQuinn Nay -> Yea  |  member ... 17733 Lashrecse Aird Nay -> Yea
--   member 1261 568821 HB2129 2017-01-19  1469 Barry Knight    Yea -> Nay  |  tally  1261 568821 HB2129 2017-01-19 official 2-5
--
-- OLD VALUES (read 2026-12-10, after CA_0726; question text "House: Subcommittee recommends reporting with substitute (5-Y 2-N)",
-- 2-5, failed, source legiscan, vote_date 2017-01-19, bill a22df458-6624-4cf0-9fc9-9ac4235b9219):
--   90874cec-6de0-48f3-90fc-49dfbd6f2e15  Lashrecse D. Aird    yea  (twin c43de95c-8be1-419f-9487-efa9d6995dcd on 569333: yea)
--   808db4b1-85c2-487d-a8b7-a6c9476859a6  M. Keith Hodges      nay  (twin 3323f9e7-4475-4dfd-becd-7e97c31fbcbc on 569333: nay)
--   ebc18df3-6c1d-4638-905e-fd55b0f12634  James A. Leftwich    nay  (twin 8f550cda-3fdd-4359-9234-dbbdc3c2c931 on 569333: nay)
--   c0c16823-5da8-4b49-9e0e-8fccaeb32a1f  Delores L. McQuinn   yea  (twin 8782cfe8-5738-4eab-a5e5-ba76e724bd25 on 569333: yea)
--   0015747e-58d3-4c95-880a-5ea0d8a5050e  Thomas C. Wright     nay  (twin 52882e19-4cf0-4bf0-b459-d8dd66aca8d0 on 569333: nay)
-- ROLLBACK: every row deleted here is saved whole (row_to_json) in
-- .planning/research/bill-history/followups/va/fu4-c5b/rollback.jsonl (sha256 6e6959cd..., read 2026-12-10 before apply). Restore:
-- INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
--
-- GATES: PRE — every staged row is a LegiScan row of its session on 568821, and its named twin is the same member's row,
--   same bill, day and position, on 569333. POST — no staged row remains; every twin remains.
--   Every statement reads by primary key only (EXPLAINed before apply; run-4 rules 6 and 10).
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0728_va_hb2129_2017_legiscan_copy_568821.sql
-- =====================================================================================================================

BEGIN;

CREATE TEMP TABLE ca_0728_rows (id uuid PRIMARY KEY, twin uuid NOT NULL, rc text NOT NULL, kept text NOT NULL, sid uuid NOT NULL) ON COMMIT DROP;
INSERT INTO ca_0728_rows (id, twin, rc, kept, sid) VALUES
  ('90874cec-6de0-48f3-90fc-49dfbd6f2e15', 'c43de95c-8be1-419f-9487-efa9d6995dcd', 'legiscan-568821', 'legiscan-569333', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('808db4b1-85c2-487d-a8b7-a6c9476859a6', '3323f9e7-4475-4dfd-becd-7e97c31fbcbc', 'legiscan-568821', 'legiscan-569333', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ebc18df3-6c1d-4638-905e-fd55b0f12634', '8f550cda-3fdd-4359-9234-dbbdc3c2c931', 'legiscan-568821', 'legiscan-569333', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('c0c16823-5da8-4b49-9e0e-8fccaeb32a1f', '8782cfe8-5738-4eab-a5e5-ba76e724bd25', 'legiscan-568821', 'legiscan-569333', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('0015747e-58d3-4c95-880a-5ea0d8a5050e', '52882e19-4cf0-4bf0-b459-d8dd66aca8d0', 'legiscan-568821', 'legiscan-569333', '9d705aa3-2783-4e59-82dc-677131a466e8');
ANALYZE ca_0728_rows;  -- the planner then joins by primary key (EXPLAINed: no scan of legislative_votes)

DO $$
DECLARE v_ok int; v_gone int;
BEGIN
  SELECT count(*) INTO v_ok FROM ca_0728_rows c
    JOIN essentials.legislative_votes v ON v.id = c.id
    JOIN essentials.legislative_votes w ON w.id = c.twin
   WHERE v.session_id = c.sid AND v.source = 'legiscan' AND v.external_vote_id = c.rc
     AND w.session_id = v.session_id AND w.external_vote_id = c.kept
     AND w.politician_id = v.politician_id AND w.bill_id = v.bill_id AND w.vote_date::date = v.vote_date::date
     AND w.position = v.position;
  SELECT count(*) INTO v_gone FROM ca_0728_rows c WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.id = c.id);
  IF v_ok + v_gone <> 5 OR (v_gone > 0 AND v_gone <> 5) THEN
    RAISE EXCEPTION 'CA_0728 PRE: % of 5 rows checked against their kept row, % already gone', v_ok, v_gone;
  END IF;
END $$;

DELETE FROM essentials.legislative_votes v USING ca_0728_rows c WHERE v.id = c.id AND v.source = 'legiscan';

DO $$
DECLARE v_left int; v_twins int;
BEGIN
  SELECT count(*) INTO v_left FROM ca_0728_rows c JOIN essentials.legislative_votes v ON v.id = c.id;
  SELECT count(DISTINCT c.twin) INTO v_twins FROM ca_0728_rows c JOIN essentials.legislative_votes w ON w.id = c.twin;
  IF v_left <> 0 OR v_twins <> (SELECT count(DISTINCT twin) FROM ca_0728_rows) THEN
    RAISE EXCEPTION 'CA_0728 POST: % rows left, % kept rows present', v_left, v_twins; END IF;
  RAISE NOTICE 'CA_0728 OK: 5 VA LegiScan copy rows deleted (HB2129 568821); kept rows on 569333 intact';
END $$;

COMMIT;
