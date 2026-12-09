-- CA_0685_tx_88r_89r_delete_legiscan_wrong_bill_senate_roll_calls.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker A1).
-- APPLIED to prod 2026-12-09 (apply-migration-file.mjs; DELETE 2,865 + 5,745) under Chris's blanket yes (follow-ups run 2).
--
-- =============================================================================
-- CA_0685: TX 88R (LegiScan 2003) and 89R (2160) — delete the 8,610 stored LegiScan member votes of 392 Senate roll calls that
-- carry ANOTHER bill's record vote
-- =============================================================================
-- WHY: bill-history 9x TX Senate wrong bill, step 3 (.planning/todos/2026-12-08-bill-history-9x-tx-senate-wrong-bill.md). LegiScan
-- files many Texas Senate record votes under a neighbouring bill: the roll call has the tally and exactly the named nays of another
-- bill's journal vote that day, while the Senate Journal shows a different vote for the bill LegiScan names. Step 2 deleted the
-- same fault's 5,010 rows in the disk-loaded sessions (2026-12-09). These two are the weekly job's sessions; Chris's decision 2
-- (follow-ups run 2): fix the job first, then delete. The job now never writes a `wrong_bill` roll call (weeklyGuard.ts, PR #2100),
-- and the 394 roll calls are `wrong_bill` rows in legiscan-corrections.tsv (this PR; 2 of them hold no stored row).
-- PROOF (2026-12-09; tools and journal copies in .planning/research/bill-history/followups/tx/fu2/ and pages/): every LegiScan
-- Senate roll call with voters in the dataset the job last loaded (88R 1,809; 89R 2,753), read on the Senate Journal (every file
-- of the date and the day before, plus LegiScan's linked file; a vote counts for every bill named since the previous vote):
-- 88R match 1,658 · other 138 · tally 6 · none 7; 89R match 2,464 · other 256 · tally 21 · none 12. Only `other` is listed, and
-- only after a second check: the bill is named in no spelling before any journal vote with LegiScan's tally, and the journal holds
-- the bill's own record votes with another tally (88R 137 + 1 read by hand; 89R 256). Controls watched failing: dropping one
-- LegiScan nay leaves 0 match and 0 other; naming the other bill as LegiScan's turns every `other` into `match`. Hand read
-- 4 + 4 (seed 20261209) plus run 1's 2 + 2: all LegiScan wrong. Stored rows equal the dataset (tally, date) on all 392.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json, read 2026-12-09 before apply) in
-- .planning/research/bill-history/followups/weekly/tx/ca0685-rollback-2003.jsonl (2,865 lines, sha256 34007d3fea645205…) and
-- ca0685-rollback-2160.jsonl (5,745 lines, sha256 f8ee2acd099ffdc3…).
-- Restore: INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
-- No row has roll_call_id or confirmed_from set. IO: two index scans on session_id (idx_leg_votes_session).
--
-- GATES: PRE — each roll call holds exactly its listed number of rows in its session, all plain LegiScan rows (or every one holds
-- 0: a re-run). POST — none remains; the delete count equals the list (8,610).
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0685_tx_88r_89r_delete_legiscan_wrong_bill_senate_roll_calls.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0685_rc (session_id uuid NOT NULL, external_vote_id text NOT NULL, n int NOT NULL, PRIMARY KEY (session_id, external_vote_id)) ON COMMIT DROP;
INSERT INTO ca0685_rc (session_id, external_vote_id, n) VALUES
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1275390', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1276557', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1276815', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1277227', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1279277', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1285779', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1286080', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1290650', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1293010', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1297859', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1298016', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1300407', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1300814', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1300868', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1302789', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1304004', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1304014', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1304168', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1304169', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1304665', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1305581', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1305601', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1306697', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1306853', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1306942', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1306972', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1307768', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1309224', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1309225', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1309295', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1309454', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1309455', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1310447', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1310565', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1311599', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1311997', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1312021', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1315184', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1315205', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1315357', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1315949', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1316292', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1316608', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1317077', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1317110', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1317209', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1317271', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1317450', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1317866', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1317915', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1317916', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1318288', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1319052', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1319315', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1320251', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1320687', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1320891', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1320914', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1321272', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1323173', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1323174', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1323698', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1323753', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1323754', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1323917', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1324212', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1324529', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1324530', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1324537', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1324538', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1324564', 2),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1324565', 2),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1325232', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1325233', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1325822', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1326060', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1326252', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1326260', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1326286', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1326544', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1326637', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327150', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327240', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327241', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327244', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327249', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327263', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327307', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327308', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327360', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1327781', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1328970', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1329449', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1329502', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1329714', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1329715', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1329772', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1330609', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1330770', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1330816', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1330817', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1330899', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1330962', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1331053', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1331109', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1332380', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1332381', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1332531', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1332532', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1332533', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1332687', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1332863', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1332884', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334049', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334053', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334105', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334123', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334188', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334251', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334281', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334300', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334420', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334422', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334655', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334898', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334946', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1334960', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1336598', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1336767', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1339282', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1340706', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1340802', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1343281', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1343858', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1343867', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1343877', 1),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1343878', 26),
  ('3b7fbda6-b88c-4723-9889-3e9faef11013', 'legiscan-1343886', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1507836', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1516510', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1516511', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1517546', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1517806', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1520078', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1522108', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1522177', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1522202', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1522230', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1522529', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1523036', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1525137', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1525494', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1525821', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1528507', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1528514', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1528515', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1528692', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1529985', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1530098', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1530457', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1531298', 2),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1531810', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1533136', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1533253', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1534751', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1534819', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1534967', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1536419', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1536732', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1537172', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1539626', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1539866', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1539984', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1542111', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1542256', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1544468', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1544677', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1544753', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1544794', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1544795', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1544815', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1545062', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1545223', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1548437', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1548901', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1548942', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1549052', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1549253', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1549290', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1549291', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1549325', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1549326', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1550376', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1550711', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1554715', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1554746', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1555659', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1555833', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1555840', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1555862', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1556014', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1556215', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1556933', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1557123', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1557125', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1557135', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1557262', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1557304', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1557439', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1557441', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1557642', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1559270', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1559271', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1559514', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1559567', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1559593', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1560153', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1560342', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1560497', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1560702', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561013', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561232', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561243', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561280', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561281', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561356', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561357', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561382', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561383', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561391', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561472', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561483', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561484', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1561486', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1562956', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563075', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563175', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563180', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563227', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563228', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563275', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563287', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563300', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563312', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563346', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1563578', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1564316', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1564317', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1565560', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1565657', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1565658', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1565759', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1565873', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1565942', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1566242', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1566251', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1566670', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1566686', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568111', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568150', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568194', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568204', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568233', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568320', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568696', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568743', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568769', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568770', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568773', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1568972', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1569034', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1570171', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1570325', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1570384', 2),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1570424', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1570533', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1570721', 2),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1570869', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1570880', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1571459', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1571589', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1571590', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1571704', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1571738', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1571739', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1572368', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1572672', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1572830', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1573373', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1573658', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1573708', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1573727', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1573765', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1574602', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1574612', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1574639', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1574715', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1574716', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1574774', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1575032', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1575533', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1575555', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1575558', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1575559', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1575667', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1577016', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1577991', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1577994', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578129', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578134', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578135', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578162', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578174', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578206', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578469', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578470', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578693', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1578709', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579662', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579681', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579721', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579724', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579731', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579749', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579838', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579889', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579897', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579902', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1579967', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1580459', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581081', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581096', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581205', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581287', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581331', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581348', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581384', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581514', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581569', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581583', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1581631', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1582402', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1582442', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1582468', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1582475', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1582540', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1582637', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1582720', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1582978', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1583806', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1583835', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1583947', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1583950', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1583986', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1584063', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1584118', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1584147', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1584159', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1584189', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1584586', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1585676', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1585822', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1585832', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1587664', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1587665', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588101', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588678', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588726', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588742', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588743', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588757', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588887', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588888', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588898', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1588987', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1589019', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1589040', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1589043', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1589576', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1592206', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594138', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594192', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594193', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594227', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594316', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594359', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594360', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594369', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1594547', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1598971', 1),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1599051', 29),
  ('28f0def6-0ea6-4747-990c-d23f211bd98f', 'legiscan-1599053', 29);

-- One read per session (session_id = constant: idx_leg_votes_session).
CREATE TEMP TABLE ca0685_rows ON COMMIT DROP AS
SELECT v.session_id, v.external_vote_id, v.source, v.roll_call_id, v.confirmed_from
  FROM essentials.legislative_votes v
 WHERE v.session_id = '3b7fbda6-b88c-4723-9889-3e9faef11013'
   AND v.external_vote_id IN (SELECT external_vote_id FROM ca0685_rc WHERE session_id = '3b7fbda6-b88c-4723-9889-3e9faef11013');
INSERT INTO ca0685_rows
SELECT v.session_id, v.external_vote_id, v.source, v.roll_call_id, v.confirmed_from
  FROM essentials.legislative_votes v
 WHERE v.session_id = '28f0def6-0ea6-4747-990c-d23f211bd98f'
   AND v.external_vote_id IN (SELECT external_vote_id FROM ca0685_rc WHERE session_id = '28f0def6-0ea6-4747-990c-d23f211bd98f');

DO $$
DECLARE v_full int; v_empty int; v_bad int;
BEGIN
  SELECT count(*) FILTER (WHERE s.n = r.n), count(*) FILTER (WHERE s.n IS NULL) INTO v_full, v_empty
    FROM ca0685_rc r
    LEFT JOIN (SELECT session_id, external_vote_id, count(*)::int AS n FROM ca0685_rows GROUP BY 1, 2) s
      ON s.session_id = r.session_id AND s.external_vote_id = r.external_vote_id;
  SELECT count(*) INTO v_bad FROM ca0685_rows x JOIN ca0685_rc r USING (session_id, external_vote_id)
   WHERE x.source <> 'legiscan' OR x.roll_call_id IS NOT NULL OR x.confirmed_from IS NOT NULL;
  IF v_bad > 0 THEN RAISE EXCEPTION 'CA_0685 PRE: % rows on these roll calls are not plain LegiScan rows', v_bad; END IF;
  IF NOT (v_full = 392 OR v_empty = 392) THEN
    RAISE EXCEPTION 'CA_0685 PRE: % of 392 roll calls hold exactly the listed rows, % hold none', v_full, v_empty;
  END IF;
END $$;

DO $$
DECLARE v_a int; v_b int;
BEGIN
  WITH d AS (
    DELETE FROM essentials.legislative_votes v
     WHERE v.session_id = '3b7fbda6-b88c-4723-9889-3e9faef11013' AND v.source = 'legiscan'
       AND v.external_vote_id IN (SELECT external_vote_id FROM ca0685_rc WHERE session_id = '3b7fbda6-b88c-4723-9889-3e9faef11013')
    RETURNING 1)
  SELECT count(*) INTO v_a FROM d;
  WITH d AS (
    DELETE FROM essentials.legislative_votes v
     WHERE v.session_id = '28f0def6-0ea6-4747-990c-d23f211bd98f' AND v.source = 'legiscan'
       AND v.external_vote_id IN (SELECT external_vote_id FROM ca0685_rc WHERE session_id = '28f0def6-0ea6-4747-990c-d23f211bd98f')
    RETURNING 1)
  SELECT count(*) INTO v_b FROM d;
  IF NOT ((v_a = 2865 AND v_b = 5745) OR (v_a = 0 AND v_b = 0)) THEN
    RAISE EXCEPTION 'CA_0685: deleted 88R % (expected 2865), 89R % (expected 5745)', v_a, v_b;
  END IF;
  RAISE NOTICE 'CA_0685: deleted 88R %, 89R %', v_a, v_b;
END $$;

DO $$
DECLARE v_left int;
BEGIN
  SELECT (SELECT count(*) FROM essentials.legislative_votes v WHERE v.session_id = '3b7fbda6-b88c-4723-9889-3e9faef11013'
            AND v.external_vote_id IN (SELECT external_vote_id FROM ca0685_rc WHERE session_id = '3b7fbda6-b88c-4723-9889-3e9faef11013'))
       + (SELECT count(*) FROM essentials.legislative_votes v WHERE v.session_id = '28f0def6-0ea6-4747-990c-d23f211bd98f'
            AND v.external_vote_id IN (SELECT external_vote_id FROM ca0685_rc WHERE session_id = '28f0def6-0ea6-4747-990c-d23f211bd98f'))
    INTO v_left;
  IF v_left <> 0 THEN RAISE EXCEPTION 'CA_0685 POST: % rows remain on the 392 roll calls', v_left; END IF;
  RAISE NOTICE 'CA_0685 OK: the 392 wrong-bill roll calls hold no rows';
END $$;

COMMIT;
