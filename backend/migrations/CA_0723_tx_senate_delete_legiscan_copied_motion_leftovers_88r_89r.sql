-- CA_0723_tx_senate_delete_legiscan_copied_motion_leftovers_88r_89r.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 4,
-- worker C1: 9x TX wrong-bill leftovers — the 46 groups run 3 left undecided).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; DELETE=1542; gates passed) under Chris's blanket yes (follow-ups run 4).
-- Re-run deletes 0. IO (pg_stat_statements, this file's statements, dry runs and apply together): ~70 MB read. DB size unchanged.
--
-- =============================================================================
-- CA_0723: TX Senate — delete the 1,542 stored LegiScan member votes of 63 roll calls that re-add another stored roll call of
--          the same vote: 88th Regular (LegiScan 2003) 15 roll calls / 286 votes, 89th Regular (2160) 48 / 1,256
-- =============================================================================
-- WHY: the fault CA_0688 and CA_0704 cleaned. LegiScan re-added whole days of Texas Senate roll calls under new ids (89R HB 4187
-- 2025-05-20: legiscan-1574781..84 and again 1588728..31, same questions, tallies and members; the journal prints the four votes
-- once each). Member pages count each such vote twice. Chris's decision 4 (follow-ups run 2, 2026-12-09): copied-motion groups
-- are corrected from the Journal, group by group; run 3 decision 2: a stored roll call is a copy only when the roll calls stored
-- with that tally and those nays outnumber the journal's. 88R and 89R are the weekly LegiScan job's sessions; its guard (PR #2100)
-- reads roll-call-copies.tsv, and the same PR lists these 63 there (61 `copy`, 2 `partial`), so they are never written again.
--
-- PROOF (tools, lists and the hand reads in .planning/research/bill-history/followups/tx/fu4-c1/; groups from fu3/s5r/unsure-groups.json):
--   Run 3's tool left these 46 groups `unsure` because a journal vote and a roll call with an unspecific question ("Vote
--   recorded in Journal", "Record vote") were both left over, or no journal vote had the group's tally. Each was read by hand
--   (ctx.txt: every journal record vote of the bill that day and the day before, other bills' votes with the same tally and nays,
--   every LegiScan Senate roll call of the bill those days with its question, tally, linked journal page and a hash of its member
--   positions). 37 groups hold copies; 9 hold none (follow-up file: wrong-bill and wrong-member leads, and SCR 9, whose 27-3
--   adoption the journal prints "(Same as previous roll call)" — the parser missed it, so the group is not a copy).
--   Two journal counts per group: the tested parser (txSenateJournal.ts) and a raw-text count of "Yeas y, Nays n" under the
--   bill's heading (rawcount.py). In every excess group the roll calls left after this delete equal the larger count.
--   Every copy's member rows have a row on its kept roll call with the same member, position, bill and day (verify.py and the PRE
--   gate below). 5 copies sit in groups with no journal vote of their tally (LegiScan's values are wrong there): each is a plain
--   repeat (same question, page, members) of a roll call the journal prints once; the kept one stays and is listed as a lead.
--   SB 29 2025-04-03 (2 `partial`): LegiScan's 0-1 listings (Eckhardt only) beside its complete 29-2 roll calls of the same two
--   motions (legiscan-1539709/1539710), which the journal prints once each with Eckhardt and Gutierrez the nays.
--   Controls, each watched failing: one flipped position on a copy -> verify FAIL (G45 legiscan-1588731); one more journal vote
--   per group -> verify FAIL in 61 groups; one tally sentence dropped per page -> raw counts fall.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-10 before apply) in
-- .planning/research/bill-history/followups/tx/fu4-c1/rollback.jsonl (1,542 lines, sha256 1404f567…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set. The map below lists each copy, its kept roll call and the rows it held.
--
-- IO: every read of legislative_votes goes through idx_leg_vote with literal lists (politician_id = ANY(the senators),
-- session_id = '<literal>', external_vote_id = ANY(<literal ids>)); the delete and the checks go by primary key. Each statement
-- EXPLAINed before the dry run (fu4-c1/explain.sql): Index Scan on idx_leg_vote / legislative_votes_pkey; no session or whole-table
-- read. The senators are every member with a row on a 88R/89R Senate roll call (run 3's read) plus every politician named
-- Creighton, Hancock, LaMantia, Springer, Whitmire, Hinojosa or Hagenbuch.
-- GATES: PRE — each copy holds exactly its listed rows, all plain LegiScan rows (or every copy holds 0: a re-run); every copy row
-- has its twin on the kept roll call; the kept roll calls hold 1,598 rows. POST — no row remains on a copy; the kept rows remain.
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0723_tx_senate_delete_legiscan_copied_motion_leftovers_88r_89r.sql
-- =============================================================================

BEGIN;

-- The 63 copies: copy_id -> kept_id (the roll call of the same vote that stays), and the rows each held when read.
CREATE TEMP TABLE ca0723_map (session_label text NOT NULL, copy_id text PRIMARY KEY, kept_id text NOT NULL, kind text NOT NULL,
  n int NOT NULL, grp text NOT NULL) ON COMMIT DROP;
INSERT INTO ca0723_map (session_label, copy_id, kept_id, kind, n, grp) VALUES
  ('88R', 'legiscan-1308248', 'legiscan-1302513', 'repeat', 26, 'G1 HB1 2023-04-17 19-12'),
  ('88R', 'legiscan-1336827', 'legiscan-1325573', 'repeat', 26, 'G2 HB2127 2023-05-15 18-13'),
  ('88R', 'legiscan-1336834', 'legiscan-1325580', 'repeat', 26, 'G2 HB2127 2023-05-15 18-13'),
  ('88R', 'legiscan-1327442', 'legiscan-1326133', 'repeat', 26, 'G3 HB2353 2023-05-15 25-6'),
  ('88R', 'legiscan-1277225', 'legiscan-1276555', 'repeat', 26, 'G4 SB994 2023-03-15 24-6'),
  ('88R', 'legiscan-1292564', 'legiscan-1291793', 'repeat', 26, 'G7 SB14 2023-04-03 19-11'),
  ('88R', 'legiscan-1292565', 'legiscan-1291794', 'repeat', 26, 'G7 SB14 2023-04-03 19-11'),
  ('88R', 'legiscan-1292566', 'legiscan-1291795', 'repeat', 26, 'G7 SB14 2023-04-03 19-11'),
  ('88R', 'legiscan-1297255', 'legiscan-1294373', 'repeat', 26, 'G9 SB2012 2023-04-05 28-3'),
  ('88R', 'legiscan-1297222', 'legiscan-1294671', 'repeat', 26, 'G12 SB6 2023-04-05 25-6'),
  ('88R', 'legiscan-1350794', 'legiscan-1307417', 'repeat', 26, 'G13 SB2381 2023-04-20 20-9'),
  ('89R', 'legiscan-1589042', 'legiscan-1574773', 'repeat', 1, 'G14 HB4850 2025-05-20 0-1'),
  ('89R', 'legiscan-1583833', 'legiscan-1572366', 'repeat', 29, 'G15 HB30 2025-05-15 22-9'),
  ('89R', 'legiscan-1574912', 'legiscan-1574727', 'repeat', 1, 'G16 HB5342 2025-05-20 0-1'),
  ('89R', 'legiscan-1572702', 'legiscan-1565674', 'repeat', 29, 'G17 SB2846 2025-05-05 26-5'),
  ('89R', 'legiscan-1572703', 'legiscan-1565675', 'repeat', 29, 'G17 SB2846 2025-05-05 26-5'),
  ('89R', 'legiscan-1572704', 'legiscan-1565676', 'repeat', 29, 'G17 SB2846 2025-05-05 26-5'),
  ('89R', 'legiscan-1572546', 'legiscan-1572312', 'repeat', 29, 'G18 SB2994 2025-05-15 25-6'),
  ('89R', 'legiscan-1572547', 'legiscan-1572313', 'repeat', 29, 'G18 SB2994 2025-05-15 25-6'),
  ('89R', 'legiscan-1572548', 'legiscan-1572314', 'repeat', 29, 'G18 SB2994 2025-05-15 25-6'),
  ('89R', 'legiscan-1598970', 'legiscan-1582474', 'repeat', 29, 'G19 HB40 2025-05-28 24-7'),
  ('89R', 'legiscan-1598969', 'legiscan-1582473', 'repeat', 29, 'G20 HB40 2025-05-28 25-6'),
  ('89R', 'legiscan-1530000', 'legiscan-1525493', 'repeat', 29, 'G21 SB509 2025-03-24 24-6'),
  ('89R', 'legiscan-1522526', 'legiscan-1522199', 'repeat', 29, 'G22 SB706 2025-03-19 26-5'),
  ('89R', 'legiscan-1522527', 'legiscan-1522200', 'repeat', 29, 'G22 SB706 2025-03-19 26-5'),
  ('89R', 'legiscan-1522528', 'legiscan-1522201', 'repeat', 29, 'G22 SB706 2025-03-19 26-5'),
  ('89R', 'legiscan-1588021', 'legiscan-1578478', 'repeat', 29, 'G24 HB3556 2025-05-25 21-10'),
  ('89R', 'legiscan-1588022', 'legiscan-1578479', 'repeat', 29, 'G24 HB3556 2025-05-25 21-10'),
  ('89R', 'legiscan-1572686', 'legiscan-1569017', 'repeat', 1, 'G25 HB166 2025-05-09 0-1'),
  ('89R', 'legiscan-1583763', 'legiscan-1577035', 'repeat', 29, 'G26 HB1393 2025-05-22 26-5'),
  ('89R', 'legiscan-1583764', 'legiscan-1577036', 'repeat', 29, 'G26 HB1393 2025-05-22 26-5'),
  ('89R', 'legiscan-1549072', 'legiscan-1548417', 'repeat', 29, 'G27 SJR27 2025-04-14 27-4'),
  ('89R', 'legiscan-1588872', 'legiscan-1585493', 'repeat', 1, 'G28 SB568 2025-05-31 0-1'),
  ('89R', 'legiscan-1530455', 'legiscan-1528689', 'repeat', 29, 'G29 SB987 2025-03-26 28-3'),
  ('89R', 'legiscan-1529160', 'legiscan-1528672', 'repeat', 29, 'G30 SB1018 2025-03-26 29-2'),
  ('89R', 'legiscan-1558014', 'legiscan-1557336', 'repeat', 29, 'G31 SB1164 2025-04-24 27-4'),
  ('89R', 'legiscan-1558015', 'legiscan-1557337', 'repeat', 29, 'G31 SB1164 2025-04-24 27-4'),
  ('89R', 'legiscan-1558016', 'legiscan-1557338', 'repeat', 29, 'G31 SB1164 2025-04-24 27-4'),
  ('89R', 'legiscan-1530002', 'legiscan-1522132', 'repeat', 29, 'G32 SB13 2025-03-19 23-8'),
  ('89R', 'legiscan-1530003', 'legiscan-1522133', 'repeat', 29, 'G32 SB13 2025-03-19 23-8'),
  ('89R', 'legiscan-1585603', 'legiscan-1585602', 'repeat', 29, 'G33 SB13 2025-05-31 23-8'),
  ('89R', 'legiscan-1587849', 'legiscan-1579695', 'repeat', 29, 'G34 HB2885 2025-05-26 28-3'),
  ('89R', 'legiscan-1587850', 'legiscan-1579696', 'repeat', 29, 'G34 HB2885 2025-05-26 28-3'),
  ('89R', 'legiscan-1587851', 'legiscan-1579697', 'repeat', 29, 'G34 HB2885 2025-05-26 28-3'),
  ('89R', 'legiscan-1587852', 'legiscan-1579698', 'repeat', 29, 'G34 HB2885 2025-05-26 28-3'),
  ('89R', 'legiscan-1560151', 'legiscan-1557133', 'repeat', 1, 'G35 SB1349 2025-04-24 0-1'),
  ('89R', 'legiscan-1560152', 'legiscan-1557134', 'repeat', 1, 'G35 SB1349 2025-04-24 0-1'),
  ('89R', 'legiscan-1529970', 'legiscan-1522136', 'repeat', 29, 'G37 SB19 2025-03-19 20-11'),
  ('89R', 'legiscan-1529973', 'legiscan-1522139', 'repeat', 29, 'G37 SB19 2025-03-19 20-11'),
  ('89R', 'legiscan-1529972', 'legiscan-1522138', 'repeat', 29, 'G38 SB19 2025-03-19 15-13'),
  ('89R', 'legiscan-1599044', 'legiscan-1579604', 'repeat', 1, 'G39 HB3254 2025-05-26 0-1'),
  ('89R', 'legiscan-1536304', 'legiscan-1539709', 'partial', 1, 'G40 SB29 2025-04-03 0-1'),
  ('89R', 'legiscan-1536305', 'legiscan-1539710', 'partial', 1, 'G40 SB29 2025-04-03 0-1'),
  ('89R', 'legiscan-1559982', 'legiscan-1559596', 'repeat', 29, 'G41 SB1718 2025-04-28 20-11'),
  ('89R', 'legiscan-1594234', 'legiscan-1579924', 'repeat', 29, 'G43 HB3689 2025-05-26 29-2'),
  ('89R', 'legiscan-1594235', 'legiscan-1579925', 'repeat', 29, 'G43 HB3689 2025-05-26 29-2'),
  ('89R', 'legiscan-1594236', 'legiscan-1579926', 'repeat', 29, 'G43 HB3689 2025-05-26 29-2'),
  ('89R', 'legiscan-1594237', 'legiscan-1579927', 'repeat', 29, 'G43 HB3689 2025-05-26 29-2'),
  ('89R', 'legiscan-1599009', 'legiscan-1579786', 'repeat', 29, 'G44 HB3866 2025-05-26 28-3'),
  ('89R', 'legiscan-1588728', 'legiscan-1574781', 'repeat', 29, 'G45 HB4187 2025-05-20 27-4'),
  ('89R', 'legiscan-1588729', 'legiscan-1574782', 'repeat', 29, 'G45 HB4187 2025-05-20 27-4'),
  ('89R', 'legiscan-1588730', 'legiscan-1574783', 'repeat', 29, 'G45 HB4187 2025-05-20 27-4'),
  ('89R', 'legiscan-1588731', 'legiscan-1574784', 'repeat', 29, 'G45 HB4187 2025-05-20 27-4');

-- Rows on the copies and on the kept roll calls, read through idx_leg_vote with literal lists (EXPLAINed: Index Scan).
CREATE TEMP TABLE ca0723_copy_rows ON COMMIT DROP AS
  SELECT v.id, v.external_vote_id, v.politician_id, v.position, v.source, v.roll_call_id, v.confirmed_from, v.bill_id, v.vote_date
    FROM essentials.legislative_votes v
   WHERE v.politician_id = ANY('{02e74087-5a81-474b-9771-62451239007a,0ad0ceaa-2aa7-477b-bafb-03e927fe81ff,0c6c482a-feba-45bc-821b-02769a810063,183d6ca3-be06-4d4f-a727-103687f80e69,1d0b1e50-5bd7-46f6-b9a9-6ca7cdfcebe6,1ea8b603-7f4d-40e5-b8c7-0ba19af17717,1ff93be4-a2d0-432b-af59-ef6ace1eb77b,2775a1c4-d7e5-45ce-9633-f1ad137c546a,29fcdf7e-e3e2-4463-b461-ffd7a34a8754,2db78ab9-242e-46cd-ba95-5c504a2c8892,32608fd7-5038-4474-bfa9-7392b5e0eb80,3aee54f8-89eb-425d-b850-19fff9f2c8ea,3e4b9b9e-22b0-43ab-b0e0-4c6b24b964e3,452cad0a-57e0-48fd-893a-4101fc41cd48,457620ac-d32b-434f-ad00-d860a5615e6d,46e0161a-6512-471a-8f75-945f78f721a0,540628fb-afea-4803-ab8e-abea3d4e603c,6153ca04-6c12-4a04-b58b-5a6db1e92861,67a35228-1353-4044-90b2-cd8fcf48de7b,6ed2b57e-4930-4099-8567-d5a6bf7b999f,77a40e10-de4c-4511-a01a-d322efd296a9,7d100649-77bc-4dd1-8845-d379ca466fa2,7db07f24-2ec9-4011-82cb-19c9e36468d6,7de0d70b-81ba-484c-aa82-43dfb4dadd0a,7e85ff40-5ad8-4374-81a9-c18e60fad8b0,92169386-c7ca-4edb-8446-56b565ad8c02,9c71e47a-131b-42f9-8264-ea16cfc13d50,ada67d5b-b7d5-4ab9-a751-59355715c3e1,ae3b54fc-4e02-4fe4-a739-50a87f443bfe,ae61e4af-16a8-44d6-933a-c4826882e103,bc4f7e5c-3ba6-43b4-8fdc-ef4995ab3dc8,bc67255e-e79d-4328-9775-a7ac7cd1efce,cde048d1-a399-46b1-8ceb-2954f2b968c0,ea7694f7-b2bb-4b53-8248-bae698545f24,eb7ef2a7-d0bb-475e-b2de-d96e6931932c,ec72b7c5-635a-4590-a730-7e1bd62ce2f7,f7f56e38-194a-4cc5-8883-cba2a61a2a62,ffd4502e-701e-4607-bd99-e5db43f60a01}'::uuid[])
     AND v.session_id = '3b7fbda6-b88c-4723-9889-3e9faef11013'
     AND v.external_vote_id = ANY('{legiscan-1277225,legiscan-1292564,legiscan-1292565,legiscan-1292566,legiscan-1297222,legiscan-1297255,legiscan-1308248,legiscan-1327442,legiscan-1336827,legiscan-1336834,legiscan-1350794}'::text[])
  UNION ALL
  SELECT v.id, v.external_vote_id, v.politician_id, v.position, v.source, v.roll_call_id, v.confirmed_from, v.bill_id, v.vote_date
    FROM essentials.legislative_votes v
   WHERE v.politician_id = ANY('{02e74087-5a81-474b-9771-62451239007a,0ad0ceaa-2aa7-477b-bafb-03e927fe81ff,0c6c482a-feba-45bc-821b-02769a810063,183d6ca3-be06-4d4f-a727-103687f80e69,1d0b1e50-5bd7-46f6-b9a9-6ca7cdfcebe6,1ea8b603-7f4d-40e5-b8c7-0ba19af17717,1ff93be4-a2d0-432b-af59-ef6ace1eb77b,2775a1c4-d7e5-45ce-9633-f1ad137c546a,29fcdf7e-e3e2-4463-b461-ffd7a34a8754,2db78ab9-242e-46cd-ba95-5c504a2c8892,32608fd7-5038-4474-bfa9-7392b5e0eb80,3aee54f8-89eb-425d-b850-19fff9f2c8ea,3e4b9b9e-22b0-43ab-b0e0-4c6b24b964e3,452cad0a-57e0-48fd-893a-4101fc41cd48,457620ac-d32b-434f-ad00-d860a5615e6d,46e0161a-6512-471a-8f75-945f78f721a0,540628fb-afea-4803-ab8e-abea3d4e603c,6153ca04-6c12-4a04-b58b-5a6db1e92861,67a35228-1353-4044-90b2-cd8fcf48de7b,6ed2b57e-4930-4099-8567-d5a6bf7b999f,77a40e10-de4c-4511-a01a-d322efd296a9,7d100649-77bc-4dd1-8845-d379ca466fa2,7db07f24-2ec9-4011-82cb-19c9e36468d6,7de0d70b-81ba-484c-aa82-43dfb4dadd0a,7e85ff40-5ad8-4374-81a9-c18e60fad8b0,92169386-c7ca-4edb-8446-56b565ad8c02,9c71e47a-131b-42f9-8264-ea16cfc13d50,ada67d5b-b7d5-4ab9-a751-59355715c3e1,ae3b54fc-4e02-4fe4-a739-50a87f443bfe,ae61e4af-16a8-44d6-933a-c4826882e103,bc4f7e5c-3ba6-43b4-8fdc-ef4995ab3dc8,bc67255e-e79d-4328-9775-a7ac7cd1efce,cde048d1-a399-46b1-8ceb-2954f2b968c0,e9ae7dbc-e266-4d10-ad47-4cd63efc5d0d,ea7694f7-b2bb-4b53-8248-bae698545f24,eb7ef2a7-d0bb-475e-b2de-d96e6931932c,ec72b7c5-635a-4590-a730-7e1bd62ce2f7,f7f56e38-194a-4cc5-8883-cba2a61a2a62,ffd4502e-701e-4607-bd99-e5db43f60a01}'::uuid[])
     AND v.session_id = '28f0def6-0ea6-4747-990c-d23f211bd98f'
     AND v.external_vote_id = ANY('{legiscan-1522526,legiscan-1522527,legiscan-1522528,legiscan-1529160,legiscan-1529970,legiscan-1529972,legiscan-1529973,legiscan-1530000,legiscan-1530002,legiscan-1530003,legiscan-1530455,legiscan-1536304,legiscan-1536305,legiscan-1549072,legiscan-1558014,legiscan-1558015,legiscan-1558016,legiscan-1559982,legiscan-1560151,legiscan-1560152,legiscan-1572546,legiscan-1572547,legiscan-1572548,legiscan-1572686,legiscan-1572702,legiscan-1572703,legiscan-1572704,legiscan-1574912,legiscan-1583763,legiscan-1583764,legiscan-1583833,legiscan-1585603,legiscan-1587849,legiscan-1587850,legiscan-1587851,legiscan-1587852,legiscan-1588021,legiscan-1588022,legiscan-1588728,legiscan-1588729,legiscan-1588730,legiscan-1588731,legiscan-1588872,legiscan-1589042,legiscan-1594234,legiscan-1594235,legiscan-1594236,legiscan-1594237,legiscan-1598969,legiscan-1598970,legiscan-1599009,legiscan-1599044}'::text[]);

CREATE TEMP TABLE ca0723_kept_rows ON COMMIT DROP AS
  SELECT v.id, v.external_vote_id, v.politician_id, v.position, v.source, v.roll_call_id, v.confirmed_from, v.bill_id, v.vote_date
    FROM essentials.legislative_votes v
   WHERE v.politician_id = ANY('{02e74087-5a81-474b-9771-62451239007a,0ad0ceaa-2aa7-477b-bafb-03e927fe81ff,0c6c482a-feba-45bc-821b-02769a810063,183d6ca3-be06-4d4f-a727-103687f80e69,1d0b1e50-5bd7-46f6-b9a9-6ca7cdfcebe6,1ea8b603-7f4d-40e5-b8c7-0ba19af17717,1ff93be4-a2d0-432b-af59-ef6ace1eb77b,2775a1c4-d7e5-45ce-9633-f1ad137c546a,29fcdf7e-e3e2-4463-b461-ffd7a34a8754,2db78ab9-242e-46cd-ba95-5c504a2c8892,32608fd7-5038-4474-bfa9-7392b5e0eb80,3aee54f8-89eb-425d-b850-19fff9f2c8ea,3e4b9b9e-22b0-43ab-b0e0-4c6b24b964e3,452cad0a-57e0-48fd-893a-4101fc41cd48,457620ac-d32b-434f-ad00-d860a5615e6d,46e0161a-6512-471a-8f75-945f78f721a0,540628fb-afea-4803-ab8e-abea3d4e603c,6153ca04-6c12-4a04-b58b-5a6db1e92861,67a35228-1353-4044-90b2-cd8fcf48de7b,6ed2b57e-4930-4099-8567-d5a6bf7b999f,77a40e10-de4c-4511-a01a-d322efd296a9,7d100649-77bc-4dd1-8845-d379ca466fa2,7db07f24-2ec9-4011-82cb-19c9e36468d6,7de0d70b-81ba-484c-aa82-43dfb4dadd0a,7e85ff40-5ad8-4374-81a9-c18e60fad8b0,92169386-c7ca-4edb-8446-56b565ad8c02,9c71e47a-131b-42f9-8264-ea16cfc13d50,ada67d5b-b7d5-4ab9-a751-59355715c3e1,ae3b54fc-4e02-4fe4-a739-50a87f443bfe,ae61e4af-16a8-44d6-933a-c4826882e103,bc4f7e5c-3ba6-43b4-8fdc-ef4995ab3dc8,bc67255e-e79d-4328-9775-a7ac7cd1efce,cde048d1-a399-46b1-8ceb-2954f2b968c0,ea7694f7-b2bb-4b53-8248-bae698545f24,eb7ef2a7-d0bb-475e-b2de-d96e6931932c,ec72b7c5-635a-4590-a730-7e1bd62ce2f7,f7f56e38-194a-4cc5-8883-cba2a61a2a62,ffd4502e-701e-4607-bd99-e5db43f60a01}'::uuid[])
     AND v.session_id = '3b7fbda6-b88c-4723-9889-3e9faef11013'
     AND v.external_vote_id = ANY('{legiscan-1276555,legiscan-1291793,legiscan-1291794,legiscan-1291795,legiscan-1294373,legiscan-1294671,legiscan-1302513,legiscan-1307417,legiscan-1325573,legiscan-1325580,legiscan-1326133}'::text[])
  UNION ALL
  SELECT v.id, v.external_vote_id, v.politician_id, v.position, v.source, v.roll_call_id, v.confirmed_from, v.bill_id, v.vote_date
    FROM essentials.legislative_votes v
   WHERE v.politician_id = ANY('{02e74087-5a81-474b-9771-62451239007a,0ad0ceaa-2aa7-477b-bafb-03e927fe81ff,0c6c482a-feba-45bc-821b-02769a810063,183d6ca3-be06-4d4f-a727-103687f80e69,1d0b1e50-5bd7-46f6-b9a9-6ca7cdfcebe6,1ea8b603-7f4d-40e5-b8c7-0ba19af17717,1ff93be4-a2d0-432b-af59-ef6ace1eb77b,2775a1c4-d7e5-45ce-9633-f1ad137c546a,29fcdf7e-e3e2-4463-b461-ffd7a34a8754,2db78ab9-242e-46cd-ba95-5c504a2c8892,32608fd7-5038-4474-bfa9-7392b5e0eb80,3aee54f8-89eb-425d-b850-19fff9f2c8ea,3e4b9b9e-22b0-43ab-b0e0-4c6b24b964e3,452cad0a-57e0-48fd-893a-4101fc41cd48,457620ac-d32b-434f-ad00-d860a5615e6d,46e0161a-6512-471a-8f75-945f78f721a0,540628fb-afea-4803-ab8e-abea3d4e603c,6153ca04-6c12-4a04-b58b-5a6db1e92861,67a35228-1353-4044-90b2-cd8fcf48de7b,6ed2b57e-4930-4099-8567-d5a6bf7b999f,77a40e10-de4c-4511-a01a-d322efd296a9,7d100649-77bc-4dd1-8845-d379ca466fa2,7db07f24-2ec9-4011-82cb-19c9e36468d6,7de0d70b-81ba-484c-aa82-43dfb4dadd0a,7e85ff40-5ad8-4374-81a9-c18e60fad8b0,92169386-c7ca-4edb-8446-56b565ad8c02,9c71e47a-131b-42f9-8264-ea16cfc13d50,ada67d5b-b7d5-4ab9-a751-59355715c3e1,ae3b54fc-4e02-4fe4-a739-50a87f443bfe,ae61e4af-16a8-44d6-933a-c4826882e103,bc4f7e5c-3ba6-43b4-8fdc-ef4995ab3dc8,bc67255e-e79d-4328-9775-a7ac7cd1efce,cde048d1-a399-46b1-8ceb-2954f2b968c0,e9ae7dbc-e266-4d10-ad47-4cd63efc5d0d,ea7694f7-b2bb-4b53-8248-bae698545f24,eb7ef2a7-d0bb-475e-b2de-d96e6931932c,ec72b7c5-635a-4590-a730-7e1bd62ce2f7,f7f56e38-194a-4cc5-8883-cba2a61a2a62,ffd4502e-701e-4607-bd99-e5db43f60a01}'::uuid[])
     AND v.session_id = '28f0def6-0ea6-4747-990c-d23f211bd98f'
     AND v.external_vote_id = ANY('{legiscan-1522132,legiscan-1522133,legiscan-1522136,legiscan-1522138,legiscan-1522139,legiscan-1522199,legiscan-1522200,legiscan-1522201,legiscan-1525493,legiscan-1528672,legiscan-1528689,legiscan-1539709,legiscan-1539710,legiscan-1548417,legiscan-1557133,legiscan-1557134,legiscan-1557336,legiscan-1557337,legiscan-1557338,legiscan-1559596,legiscan-1565674,legiscan-1565675,legiscan-1565676,legiscan-1569017,legiscan-1572312,legiscan-1572313,legiscan-1572314,legiscan-1572366,legiscan-1574727,legiscan-1574773,legiscan-1574781,legiscan-1574782,legiscan-1574783,legiscan-1574784,legiscan-1577035,legiscan-1577036,legiscan-1578478,legiscan-1578479,legiscan-1579604,legiscan-1579695,legiscan-1579696,legiscan-1579697,legiscan-1579698,legiscan-1579786,legiscan-1579924,legiscan-1579925,legiscan-1579926,legiscan-1579927,legiscan-1582473,legiscan-1582474,legiscan-1585493,legiscan-1585602}'::text[]);

DO $$
DECLARE v_full int; v_empty int; v_bad int; v_unmatched int; v_kept int;
BEGIN
  IF (SELECT count(*) FROM ca0723_map) <> 63 THEN RAISE EXCEPTION 'CA_0723 PRE: map holds % copies, expected 63', (SELECT count(*) FROM ca0723_map); END IF;
  SELECT count(*) FILTER (WHERE s.n = m.n), count(*) FILTER (WHERE s.n IS NULL) INTO v_full, v_empty
    FROM ca0723_map m LEFT JOIN (SELECT external_vote_id, count(*)::int AS n FROM ca0723_copy_rows GROUP BY 1) s ON s.external_vote_id = m.copy_id;
  IF v_full <> 63 AND v_empty <> 63 THEN
    RAISE EXCEPTION 'CA_0723 PRE: % of 63 copies hold exactly the listed rows, % hold none', v_full, v_empty; END IF;
  SELECT count(*) INTO v_bad FROM ca0723_copy_rows WHERE source <> 'legiscan' OR roll_call_id IS NOT NULL OR confirmed_from IS NOT NULL;
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0723 PRE: % rows on the copies are not plain LegiScan rows', v_bad; END IF;
  -- every member row of a copy has a row on its kept roll call: same member, same position, same bill and day
  SELECT count(*) INTO v_unmatched FROM ca0723_copy_rows c JOIN ca0723_map m ON m.copy_id = c.external_vote_id
   WHERE NOT EXISTS (SELECT 1 FROM ca0723_kept_rows k WHERE k.external_vote_id = m.kept_id AND k.politician_id = c.politician_id
                       AND k.position = c.position AND k.bill_id = c.bill_id AND k.vote_date::date = c.vote_date::date);
  IF v_unmatched > 0 THEN RAISE EXCEPTION 'CA_0723 PRE: % copy rows have no same-member same-position row on the kept roll call', v_unmatched; END IF;
  SELECT count(*) INTO v_kept FROM ca0723_kept_rows;
  IF v_kept <> 1598 THEN RAISE EXCEPTION 'CA_0723 PRE: kept roll calls hold % rows, expected 1598', v_kept; END IF;
END $$;

DO $$
DECLARE v_n int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes v
     WHERE v.id = ANY(ARRAY(SELECT id FROM ca0723_copy_rows)) AND v.source = 'legiscan'
    RETURNING 1)
  SELECT count(*) INTO v_n FROM d;
  IF v_n NOT IN (0, 1542) THEN RAISE EXCEPTION 'CA_0723: deleted % rows, expected 1542 (or 0 on a re-run)', v_n; END IF;
  RAISE NOTICE 'CA_0723: deleted % rows', v_n;
END $$;

DO $$
DECLARE v_left int; v_kept int;
BEGIN
  SELECT count(*) INTO v_left FROM essentials.legislative_votes v WHERE v.id = ANY(ARRAY(SELECT id FROM ca0723_copy_rows));
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0723 POST: % rows remain on the copies', v_left; END IF;
  SELECT count(*) INTO v_kept FROM essentials.legislative_votes v WHERE v.id = ANY(ARRAY(SELECT id FROM ca0723_kept_rows));
  IF v_kept <> 1598 THEN RAISE EXCEPTION 'CA_0723 POST: kept roll calls hold % rows, expected 1598', v_kept; END IF;
  RAISE NOTICE 'CA_0723 OK: 63 copies hold no rows; the kept roll calls'' % rows unchanged', v_kept;
END $$;

COMMIT;
