-- CA_0492_wa_legiscan_ids_six_sitting_members.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-05.
-- APPLIED to prod 2026-12-05 (apply-migration-file.mjs; gate passed: 6 rows). Fill then applied with
-- legiscan-member-fill.ts: 2037 votes 0 -> 9,966, sponsors filled 131; 2166 votes 0 -> 8,378, sponsors filled 165.
--
-- =============================================================================
-- CA_0492: link six sitting Washington legislators to their LegiScan person ids, by seat
-- =============================================================================
-- WHY: bill-history task 3.5 (.planning/todos/2026-12-05-bill-history-27-p3-5-fill-wa-vote-gaps.md). Task 3.4's
-- comparison (PR #1820) found six sitting WA members with 0 rows in the two LegiScan sessions we hold for WA
-- (2023-24 = 2037, 2025-26 = 2166): their LegiScan person ids were never linked, so the importer skipped their votes.
-- Before task ID-3 (#1811) the importer paired new LegiScan people by name, and these six names differ
-- (Monica Stonier / Monica Jurado Stonier, Judith / Judy Warnick, Sharon Santos / Sharon Tomiko Santos,
-- Rebecca Saldana / Saldaña) or were never re-tried.
--
-- CHECK (read-only, 2026-12-05; no LegiScan query): the importer's own seat pairing (pairLegiscanPerson +
-- loadSeatCandidates('WA'), src/lib/legiscan) over LegiScan's people files for both sessions
-- (.planning/research/legiscan-cache/datasets/WA-2037, WA-2166; script .planning/research/bill-history/3-5/wa-pair.mts)
-- paired exactly these six, each with: LegiScan seat = a seat the politician holds; family name agrees; the politician
-- has a seat-matched Open States id. Every other unlinked WA LegiScan person failed to pair (all former members).
--   20641 Jenny Graham          Rep HD-006B -> House 6    a9a04d0e-04a6-46c2-b8ce-cebfdd272b19
--   3523  Judith Warnick        Sen SD-013  -> Senate 13  b316dce9-ed2e-44f6-b974-bf639cacb816
--   18538 Rebecca Saldana       Sen SD-037  -> Senate 37  4218b4c2-d642-431e-a279-5aff5100379f
--   3568  Sharon Santos         Rep HD-037A -> House 37   d5c6e6e4-c474-41fa-ab96-bd237c8ff4de
--   14824 Monica Stonier        Rep HD-049B -> House 49   e3e2c4be-bc12-43c3-9e86-4ba229d44346
--   20603 Mari Leavitt          Rep HD-028A -> House 28   7b992556-5e0d-488a-92f7-942ab56660c1
--
-- WHAT THIS DOES: inserts six legislative_politician_id_map rows (id_type 'legiscan', match_method 'id_crosswalk',
--   the same shape the importer writes for a seat pairing). Overwrites nothing. Idempotent: a re-run inserts 0 rows.
--   Votes and sponsorships are loaded afterwards by scripts/bill-history/legiscan-member-fill.ts.
--
-- GATE: before — each LegiScan id is unlinked or already linked to the same politician; each politician currently
--   holds the listed WA seat and has a trusted Open States id. After — all six rows present, one politician each.

BEGIN;

CREATE TEMP TABLE ca0492_rows (legiscan_id text, pid uuid, district_type text, geo_id text, legiscan_seat text) ON COMMIT DROP;
INSERT INTO ca0492_rows VALUES
  ('20641', 'a9a04d0e-04a6-46c2-b8ce-cebfdd272b19', 'STATE_LOWER', '53006', 'Rep HD-006B'),
  ('3523',  'b316dce9-ed2e-44f6-b974-bf639cacb816', 'STATE_UPPER', '53013', 'Sen SD-013'),
  ('18538', '4218b4c2-d642-431e-a279-5aff5100379f', 'STATE_UPPER', '53037', 'Sen SD-037'),
  ('3568',  'd5c6e6e4-c474-41fa-ab96-bd237c8ff4de', 'STATE_LOWER', '53037', 'Rep HD-037A'),
  ('14824', 'e3e2c4be-bc12-43c3-9e86-4ba229d44346', 'STATE_LOWER', '53049', 'Rep HD-049B'),
  ('20603', '7b992556-5e0d-488a-92f7-942ab56660c1', 'STATE_LOWER', '53028', 'Rep HD-028A');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.legiscan_id || ' already on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0492_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0492 PRE: LegiScan id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad
    FROM ca0492_rows r
   WHERE NOT EXISTS (
           SELECT 1 FROM essentials.office_current_holder och
             JOIN essentials.offices o ON o.id = och.office_id
             JOIN essentials.districts d ON d.id = o.district_id
            WHERE och.politician_id = r.pid AND d.district_type = r.district_type AND d.geo_id = r.geo_id)
      OR NOT EXISTS (
           SELECT 1 FROM essentials.legislative_politician_id_map m
            WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.match_method IN ('seat','id_crosswalk','manual'));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0492 PRE: seat or Open States id not as checked: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, 'legiscan', r.legiscan_id, now(),
       'legiscan-state-people sessions 2037, 2166; LegiScan seat ' || r.legiscan_seat ||
       ' = a seat the politician holds; family name agrees; politician has a seat-matched Open States id (pairLegiscanPerson, CA_0492)',
       'id_crosswalk'
  FROM ca0492_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0492_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.pid
   WHERE m.match_method IN ('seat','id_crosswalk','manual');
  IF v_n <> 6 THEN RAISE EXCEPTION 'CA_0492 POST: % of 6 rows present', v_n; END IF;
  RAISE NOTICE 'CA_0492 OK: 6 WA LegiScan ids linked by seat';
END $$;

COMMIT;
