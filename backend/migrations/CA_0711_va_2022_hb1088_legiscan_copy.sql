-- CA_0711_va_2022_hb1088_legiscan_copy.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3, A3).
--
-- =====================================================================================================================
-- CA_0711: delete 8 LegiScan member votes in VA that repeat the same member's vote on another record of the same LIS vote
-- =====================================================================================================================
-- WHY (todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, run 3): LegiScan keeps, for some LIS votes, a second
-- roll call on the same bill and day (an earlier tally, or other wording). The disk supplement wrote members from both, so some
-- members hold two rows for one vote. Each roll call below was read on the bill's LIS history (legacylis.virginia.gov
-- legp604.exe?<code>+sum+<bill>; LIS lists the vote ONCE that day) and on LIS's vote page (names by position): the kept roll call
-- is LIS's record (its text, and names equal to the page or nearest); the copy is the other record. Same rule as CA_0664 and
-- CA_0694-CA_0696 (run-2 precedent): a copy row is deleted only where the same member holds a row on the kept roll call (which
-- may be an Open States roll call); copy rows of members the kept roll call lacks are kept.
--   copy roll call -> kept roll call   bill  date  rows deleted  (LIS evidence; why)
-- VA 2022 (session 8a194a94-03b0-4633-bb54-e799ce8e2351): 8 rows; rollback fu3/mig3-2022-rollback.jsonl (CA_0707 2022 rows: mig3-2022-ca0707-rollback.jsonl)
--   legiscan-1141981 -> legiscan-1141982  HB1088  2022-02-11  8 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?221+vot+H07V0090+HB1088; read by hand (fu3 A3): LIS lists one vote that day; LegiScan 'House: Reported from Counties, Cities and Towns (22-Y 0-N)' has the same 22 names as the page and as the kept roll call (its text is LIS's): the same vote without the amendment wording)
--
-- The copies are also listed in data/bill-history/roll-call-copies.tsv (decision copy), so the supplement (listed_copy) and
-- the weekly job never write them again.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json) in
-- .planning/research/bill-history/followups/va/fu3/mig3-<label>-rollback.jsonl (read 2026-12-10 before apply). Restore:
-- INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
--
-- GATES: PRE — every staged row is a LegiScan row of its session on its named copy roll call, and its named twin is the same
--   member's row on another roll call of the same bill and day (any source). POST — no staged row remains; every twin remains.
--   Every statement reads by primary key only (EXPLAINed before apply; follow-ups run 3 rule 10).
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0711_va_2022_hb1088_legiscan_copy.sql
-- =====================================================================================================================

BEGIN;

CREATE TEMP TABLE ca_0711_rows (id uuid PRIMARY KEY, twin uuid NOT NULL, rc text NOT NULL, sid uuid NOT NULL) ON COMMIT DROP;
INSERT INTO ca_0711_rows (id, twin, rc, sid) VALUES
  ('0ac0ddff-81a7-42ec-95a8-6b911e62816a', '4a408dc0-3125-44ff-bfe4-56d6da25beda', 'legiscan-1141981', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('2ad45037-8013-45f0-81d6-c87a76e8f8e4', '46ebdb10-bebb-44ea-b75e-fe00fdaea16d', 'legiscan-1141981', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('3cb41f5c-e64d-4047-b056-439e4d706609', '4ec09838-b6cf-4628-8154-9a8ddfb993d4', 'legiscan-1141981', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('5be0f632-2f9d-47f2-aa41-064f8e32c04a', '0c34c2f6-5356-4cb0-865c-e0c460aad21c', 'legiscan-1141981', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('69ee7aa7-cf03-4dab-82f9-0c76c9542c20', '0deebb1b-b70f-49fa-8f55-460ea3283972', 'legiscan-1141981', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('8c5f33ac-ef95-4588-bea7-eecf4b4a5ed7', '46183913-0e41-4287-bb8e-ce11ac64b1d4', 'legiscan-1141981', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('adda59b2-c934-4752-b83c-7f8137919e44', 'aac09b53-dc52-400d-bf78-cc3395ff76c6', 'legiscan-1141981', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('e05af377-b396-470f-a602-e25f34b0edd4', '3ad5bd09-73ed-4173-b82b-dde378d5e843', 'legiscan-1141981', '8a194a94-03b0-4633-bb54-e799ce8e2351');
ANALYZE ca_0711_rows;  -- the planner then joins by primary key (EXPLAINed: no scan of legislative_votes)

DO $$
DECLARE v_ok int; v_gone int;
BEGIN
  SELECT count(*) INTO v_ok FROM ca_0711_rows c
    JOIN essentials.legislative_votes v ON v.id = c.id
    JOIN essentials.legislative_votes w ON w.id = c.twin
   WHERE v.session_id = c.sid AND v.source = 'legiscan' AND v.external_vote_id = c.rc
     AND w.session_id = v.session_id AND w.external_vote_id <> v.external_vote_id
     AND w.politician_id = v.politician_id AND w.bill_id = v.bill_id AND w.vote_date::date = v.vote_date::date;
  SELECT count(*) INTO v_gone FROM ca_0711_rows c WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.id = c.id);
  IF v_ok + v_gone <> 8 OR (v_gone > 0 AND v_gone <> 8) THEN
    RAISE EXCEPTION 'CA_0711 PRE: % of 8 rows checked against their kept row, % already gone', v_ok, v_gone;
  END IF;
END $$;

DELETE FROM essentials.legislative_votes v USING ca_0711_rows c WHERE v.id = c.id AND v.source = 'legiscan';

DO $$
DECLARE v_left int; v_twins int;
BEGIN
  SELECT count(*) INTO v_left FROM ca_0711_rows c JOIN essentials.legislative_votes v ON v.id = c.id;
  SELECT count(DISTINCT c.twin) INTO v_twins FROM ca_0711_rows c JOIN essentials.legislative_votes w ON w.id = c.twin;
  IF v_left <> 0 OR v_twins <> (SELECT count(DISTINCT twin) FROM ca_0711_rows) THEN
    RAISE EXCEPTION 'CA_0711 POST: % rows left, % kept rows present', v_left, v_twins; END IF;
  RAISE NOTICE 'CA_0711 OK: 8 VA LegiScan copy rows deleted; kept rows intact';
END $$;

COMMIT;
