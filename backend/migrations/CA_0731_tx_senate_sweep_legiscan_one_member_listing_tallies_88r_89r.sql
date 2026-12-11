-- CA_0731_tx_senate_sweep_legiscan_one_member_listing_tallies_88r_89r.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 4,
-- worker C1c: 9x TX "(Same as previous roll call)" sweep, Chris's ruling of 2026-12-10 and the head's go of that day).
-- APPLIED to prod 2026-12-10 (apply-migration-file.mjs; UPDATE 589; gates passed). Re-run: 0.
-- IO (pg_stat_statements, the three migrations): ~18 MB read; the sweep's reads ~61 MB. DB size 43 GB before and after.
-- Weekly replay after apply (the job's own queueRollCall with the guard; 88R disk folder 6913b0f5…, 89R our bucket ZIP 30609b2c…):
-- 0 of 750 (88R) and 0 of 1,177 (89R) compared rows changed, 0 copy rows written; without the guard 636 and 1,062 changed and the
-- copies written again (control).
--
-- =============================================================================
-- CA_0731: TX Senate, 88th (LegiScan 2003) and 89th (2160) Regular — 522 LegiScan one-member listings: stored tally set to the Senate Journal's (589 rows)
-- =============================================================================
-- WHY: Chris 2026-12-10 (run-4 ledger, "YES — TX '(Same as previous roll call)' follow-up"): correct the three named roll calls
-- (88R HB 19 1324636, SB 2015 1294626, 89R SB 1349 1557133) to the Senate Journal and sweep every stored 88R/89R Senate roll call
-- against it; wrong values corrected under run-4 rule 11 (a repeat of a vote the journal prints once, or another bill's vote that
-- bill already holds, deleted as a copy; a wrong member or position set to the journal's; stored tallies set to the journal's).
-- The head's go (2026-12-10) covers every shape in this file, the one-member listings' tallies included.
--
-- HOW (sweep, read-only first; tools and lists in .planning/research/bill-history/followups/tx/fu4-c1c/, README in each tool):
-- every stored Senate roll call (3,481; 82,129 rows, read through idx_leg_vote with literal senator and session lists) was tied to
-- one Senate Journal record vote of its bill on its day or the day before (133 saved pages, parsed by txSenateJournal.ts, each vote
-- resolved per printed label: "A. Hinojosa" and "J. Hinojosa" are two senators in 89R and are never keyed on the surname), by motion
-- family and then by every stored member's position (sweep2.py). The journal pages: https://journals.senate.texas.gov/SJRNL/<88R|89R>/HTML/<file>.
-- Controls watched failing: a flipped journal position, a hidden journal vote, the Hinojosas keyed on the surname (sweep); a flipped
-- position, a missing twin row, a changed dataset vote (plan.py); a wrong old value and a row left out (this file's PRE and POST).
--
-- WHAT THE JOURNAL SAYS: where the journal prints a vote's nays but not its yeas ("Yeas 30, Nays 1. Nays: Hall."), LegiScan lists only
-- the named members and stores the roll call as 0-1 (or 0-2, 0-0 with one absent). The members' positions are the journal's; the
-- stored tally is not. Each roll call's tally is set to the one journal vote it stands for (its bill, day, motion family and every
-- listed member's position); 15 listings that fit journal votes with different tallies are left (cannot tie to one vote).
--
-- WEEKLY JOB: legiscan-corrections.tsv gets a `tally` row per roll call (same PR); the job writes the journal's counts.
--
-- OLD VALUES (read 2026-12-10 before apply; every touched row whole in fu4-c1c/rollback.jsonl): roll call, bill, day, stored -> journal (rows):
--   88R legiscan-1277193 SB599 2023-03-16 0-1 -> 29-1 (2) [88RSJ03-16-F.HTM#rv6]
--   88R legiscan-1277194 SB599 2023-03-16 0-1 -> 29-1 (2) [88RSJ03-16-F.HTM#rv5]
--   88R legiscan-1278474 SB643 2023-03-16 0-1 -> 29-1 (2) [88RSJ03-16-F.HTM#rv12]
--   88R legiscan-1279288 SJR44 2023-03-20 0-1 -> 30-1 (1) [88RSJ03-20-F.HTM#rv2]
--   88R legiscan-1279289 SJR44 2023-03-20 0-1 -> 30-1 (1) [88RSJ03-20-F.HTM#rv1]
--   88R legiscan-1285778 SJR35 2023-03-27 0-1 -> 29-1 (2) [88RSJ03-27-F.HTM#rv8]
--   88R legiscan-1286079 SJR35 2023-03-27 0-1 -> 29-1 (2) [88RSJ03-27-F.HTM#rv7]
--   88R legiscan-1287004 SB1089 2023-03-28 0-1 -> 29-1 (2) [88RSJ03-28-F.HTM#rv4]
--   88R legiscan-1287005 SB1089 2023-03-28 0-1 -> 29-1 (2) [88RSJ03-28-F.HTM#rv3]
--   88R legiscan-1288970 SB1602 2023-03-29 0-1 -> 30-1 (1) [88RSJ03-29-F.HTM#rv26]
--   88R legiscan-1288971 SB1602 2023-03-29 0-1 -> 30-1 (1) [88RSJ03-29-F.HTM#rv25]
--   88R legiscan-1288973 SB1318 2023-03-29 0-1 -> 30-1 (1) [88RSJ03-29-F.HTM#rv10]
--   88R legiscan-1290512 SB895 2023-03-30 0-1 -> 30-1 (1) [88RSJ03-30-F.HTM#rv14]
--   88R legiscan-1290513 SB895 2023-03-30 0-1 -> 30-1 (1) [88RSJ03-30-F.HTM#rv13]
--   88R legiscan-1291869 SB1236 2023-04-03 0-1 -> 29-1 (2) [88RSJ04-03-F.HTM#rv18]
--   88R legiscan-1291870 SB1236 2023-04-03 0-1 -> 29-1 (2) [88RSJ04-03-F.HTM#rv17]
--   88R legiscan-1293009 SB2014 2023-04-04 0-1 -> 30-1 (1) [88RSJ04-04-F.HTM#rv44]
--   88R legiscan-1294406 SB386 2023-04-05 0-1 -> 30-1 (1) [88RSJ04-05-F.HTM#rv4]
--   88R legiscan-1294407 SB386 2023-04-05 0-1 -> 30-1 (1) [88RSJ04-05-F.HTM#rv3]
--   88R legiscan-1294575 SB23 2023-04-05 0-1 -> 30-1 (1) [88RSJ04-05-F.HTM#rv6]
--   88R legiscan-1294576 SB23 2023-04-05 0-1 -> 30-1 (1) [88RSJ04-05-F.HTM#rv5]
--   88R legiscan-1294632 SB426 2023-04-05 0-1 -> 30-1 (1) [88RSJ04-05-F.HTM#rv36]
--   88R legiscan-1294633 SB426 2023-04-05 0-1 -> 30-1 (1) [88RSJ04-05-F.HTM#rv35]
--   88R legiscan-1294664 SB7 2023-04-05 0-1 -> 30-1 (1) [88RSJ04-05-F.HTM#rv49]
--   88R legiscan-1298135 SB1427 2023-04-11 0-1 -> 30-1 (1) [88RSJ04-11-F.HTM#rv6]
--   88R legiscan-1298136 SB1427 2023-04-11 0-1 -> 30-1 (1) [88RSJ04-11-F.HTM#rv5]
--   88R legiscan-1298140 SB1909 2023-04-06 0-1 -> 30-1 (1) [88RSJ04-06-F1.HTM#rv18]
--   88R legiscan-1298141 SB1909 2023-04-06 0-1 -> 30-1 (1) [88RSJ04-06-F1.HTM#rv17]
--   88R legiscan-1298154 SB19 2023-04-11 0-1 -> 30-1 (1) [88RSJ04-11-F.HTM#rv18]
--   88R legiscan-1298155 SB19 2023-04-11 0-1 -> 30-1 (1) [88RSJ04-11-F.HTM#rv17]
--   88R legiscan-1298537 SJR5 2023-04-11 0-1 -> 30-1 (1) [88RSJ04-11-F.HTM#rv20]
--   88R legiscan-1298538 SJR5 2023-04-11 0-1 -> 30-1 (1) [88RSJ04-11-F.HTM#rv19]
--   88R legiscan-1302446 SB1484 2023-04-17 0-1 -> 30-1 (1) [88RSJ04-17-F.HTM#rv63]
--   88R legiscan-1302447 SB1484 2023-04-17 0-1 -> 30-1 (1) [88RSJ04-17-F.HTM#rv62]
--   88R legiscan-1302766 SB200 2023-04-17 0-1 -> 30-1 (1) [88RSJ04-17-F.HTM#rv30]
--   88R legiscan-1302767 SB200 2023-04-17 0-1 -> 30-1 (1) [88RSJ04-17-F.HTM#rv29]
--   88R legiscan-1302853 SB1083 2023-04-17 0-1 -> 30-1 (1) [88RSJ04-17-F.HTM#rv26]
--   88R legiscan-1302854 SB1083 2023-04-17 0-1 -> 30-1 (1) [88RSJ04-17-F.HTM#rv25]
--   88R legiscan-1303852 SB1243 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv16]
--   88R legiscan-1303853 SB1243 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv15]
--   88R legiscan-1303860 SB1269 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv26]
--   88R legiscan-1303861 SB1269 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv25]
--   88R legiscan-1304089 SB926 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv8]
--   88R legiscan-1304090 SB926 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv7]
--   88R legiscan-1304220 SB553 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv14]
--   88R legiscan-1304221 SB553 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv13]
--   88R legiscan-1304480 SB526 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv12]
--   88R legiscan-1304481 SB526 2023-04-18 0-1 -> 30-1 (1) [88RSJ04-18-F.HTM#rv11]
--   88R legiscan-1305597 SB267 2023-04-19 0-1 -> 30-1 (1) [88RSJ04-19-F1.HTM#rv9]
--   88R legiscan-1305598 SB267 2023-04-19 0-1 -> 30-1 (1) [88RSJ04-19-F1.HTM#rv8]
--   88R legiscan-1305669 SB785 2023-04-19 0-1 -> 30-1 (1) [88RSJ04-19-F1.HTM#rv39]
--   88R legiscan-1305670 SB785 2023-04-19 0-1 -> 30-1 (1) [88RSJ04-19-F1.HTM#rv38]
--   88R legiscan-1305685 SB1710 2023-04-19 0-1 -> 30-1 (1) [88RSJ04-19-F1.HTM#rv15]
--   88R legiscan-1305686 SB1710 2023-04-19 0-1 -> 30-1 (1) [88RSJ04-19-F1.HTM#rv14]
--   88R legiscan-1308624 SB2315 2023-04-24 0-1 -> 29-1 (2) [88RSJ04-24-F.HTM#rv42]
--   88R legiscan-1308625 SB2315 2023-04-24 0-1 -> 29-1 (2) [88RSJ04-24-F.HTM#rv41]
--   88R legiscan-1309217 SB2171 2023-04-24 0-1 -> 29-1 (2) [88RSJ04-24-F.HTM#rv54]
--   88R legiscan-1309218 SB2171 2023-04-24 0-1 -> 29-1 (2) [88RSJ04-24-F.HTM#rv53]
--   88R legiscan-1310448 SB1404 2023-04-25 0-1 -> 29-1 (1) [88RSJ04-25-F.HTM#rv41]
--   88R legiscan-1310449 SB1404 2023-04-25 0-1 -> 29-1 (1) [88RSJ04-25-F.HTM#rv40]
--   88R legiscan-1310482 SB2468 2023-04-25 0-1 -> 29-1 (1) [88RSJ04-25-F.HTM#rv24]
--   88R legiscan-1310483 SB2468 2023-04-25 0-1 -> 29-1 (1) [88RSJ04-25-F.HTM#rv23]
--   88R legiscan-1310564 SB2120 2023-04-25 0-1 -> 29-1 (2) [88RSJ04-25-F.HTM#rv46]
--   88R legiscan-1311511 SB1050 2023-04-26 0-1 -> 30-1 (1) [88RSJ04-26-F.HTM#rv78]
--   88R legiscan-1311512 SB1050 2023-04-26 0-1 -> 30-1 (1) [88RSJ04-26-F.HTM#rv77]
--   88R legiscan-1311577 SB997 2023-04-26 0-1 -> 30-1 (1) [88RSJ04-26-F.HTM#rv13]
--   88R legiscan-1311578 SB997 2023-04-26 0-1 -> 30-1 (1) [88RSJ04-26-F.HTM#rv12]
--   88R legiscan-1311581 SB1075 2023-04-26 0-1 -> 30-1 (1) [88RSJ04-26-F.HTM#rv42]
--   88R legiscan-1311582 SB1075 2023-04-26 0-1 -> 30-1 (1) [88RSJ04-26-F.HTM#rv41]
--   88R legiscan-1312026 SB1794 2023-04-26 0-1 -> 30-1 (1) [88RSJ04-26-F.HTM#rv8]
--   88R legiscan-1312027 SB1794 2023-04-26 0-1 -> 30-1 (1) [88RSJ04-26-F.HTM#rv7]
--   88R legiscan-1315178 SB2017 2023-04-27 0-1 -> 30-1 (1) [88RSJ04-27-F.HTM#rv32]
--   88R legiscan-1315179 SB2017 2023-04-27 0-1 -> 30-1 (1) [88RSJ04-27-F.HTM#rv31]
--   88R legiscan-1315291 SB577 2023-04-27 0-1 -> 30-1 (1) [88RSJ04-27-F.HTM#rv2]
--   88R legiscan-1315292 SB577 2023-04-27 0-1 -> 30-1 (1) [88RSJ04-27-F.HTM#rv1]
--   88R legiscan-1315386 SB1592 2023-04-27 0-1 -> 30-1 (1) [88RSJ04-27-F.HTM#rv4]
--   88R legiscan-1315387 SB1592 2023-04-27 0-1 -> 30-1 (1) [88RSJ04-27-F.HTM#rv3]
--   88R legiscan-1315426 SB1098 2023-04-27 0-1 -> 30-1 (1) [88RSJ04-27-F.HTM#rv18]
--   88R legiscan-1315913 SB1341 2023-05-01 0-1 -> 30-1 (1) [88RSJ05-01-F.HTM#rv20]
--   88R legiscan-1315914 SB1341 2023-05-01 0-1 -> 30-1 (1) [88RSJ05-01-F.HTM#rv19]
--   88R legiscan-1317022 SB2612 2023-05-02 0-1 -> 30-1 (1) [88RSJ05-02-F.HTM#rv23]
--   88R legiscan-1317023 SB2612 2023-05-02 0-1 -> 30-1 (1) [88RSJ05-02-F.HTM#rv22]
--   88R legiscan-1317101 SB2200 2023-05-02 0-1 -> 30-1 (1) [88RSJ05-02-F.HTM#rv41]
--   88R legiscan-1317102 SB2200 2023-05-02 0-1 -> 30-1 (1) [88RSJ05-02-F.HTM#rv40]
--   88R legiscan-1318113 SB2250 2023-05-03 0-1 -> 30-1 (1) [88RSJ05-03-F.HTM#rv10]
--   88R legiscan-1318114 SB2250 2023-05-03 0-1 -> 30-1 (1) [88RSJ05-03-F.HTM#rv9]
--   88R legiscan-1318135 SB418 2023-05-03 0-1 -> 30-1 (1) [88RSJ05-03-F.HTM#rv18]
--   88R legiscan-1318136 SB418 2023-05-03 0-1 -> 30-1 (1) [88RSJ05-03-F.HTM#rv17]
--   88R legiscan-1318731 HB2308 2023-05-04 0-1 -> 30-1 (1) [88RSJ05-04-F.HTM#rv9]
--   88R legiscan-1318732 HB2308 2023-05-04 0-1 -> 30-1 (1) [88RSJ05-04-F.HTM#rv8]
--   88R legiscan-1318946 SB1664 2023-05-04 0-1 -> 30-1 (1) [88RSJ05-04-F.HTM#rv23]
--   88R legiscan-1318947 SB1664 2023-05-04 0-1 -> 30-1 (1) [88RSJ05-04-F.HTM#rv22]
--   88R legiscan-1319419 SB1098 2023-04-27 0-1 -> 30-1 (1) [88RSJ04-27-F.HTM#rv17]
--   88R legiscan-1320181 SB1251 2023-05-08 0-1 -> 30-1 (1) [88RSJ05-08-F.HTM#rv2]
--   88R legiscan-1320182 SB1251 2023-05-08 0-1 -> 30-1 (1) [88RSJ05-08-F.HTM#rv1]
--   88R legiscan-1321320 HJR3 2023-05-09 0-1 -> 30-1 (1) [88RSJ05-09-F.HTM#rv4]
--   88R legiscan-1321321 HJR3 2023-05-09 0-1 -> 30-1 (1) [88RSJ05-09-F.HTM#rv3]
--   88R legiscan-1321348 HB1595 2023-05-09 0-1 -> 30-1 (1) [88RSJ05-09-F.HTM#rv2]
--   88R legiscan-1321349 HB1595 2023-05-09 0-1 -> 30-1 (1) [88RSJ05-09-F.HTM#rv1]
--   88R legiscan-1321457 HB2371 2023-05-09 0-1 -> 30-1 (1) [88RSJ05-09-F.HTM#rv27]
--   88R legiscan-1321458 HB2371 2023-05-09 0-1 -> 30-1 (1) [88RSJ05-09-F.HTM#rv26]
--   88R legiscan-1322819 HB492 2023-05-10 0-1 -> 29-1 (2) [88RSJ05-10-F.HTM#rv2]
--   88R legiscan-1322820 HB492 2023-05-10 0-1 -> 29-1 (2) [88RSJ05-10-F.HTM#rv1]
--   88R legiscan-1322837 HB2759 2023-05-10 0-1 -> 29-1 (2) [88RSJ05-10-F.HTM#rv66]
--   88R legiscan-1322838 HB2759 2023-05-10 0-1 -> 29-1 (2) [88RSJ05-10-F.HTM#rv65]
--   88R legiscan-1322997 SB1430 2023-05-10 0-1 -> 29-1 (2) [88RSJ05-10-F.HTM#rv18]
--   88R legiscan-1322998 SB1430 2023-05-10 0-1 -> 29-1 (2) [88RSJ05-10-F.HTM#rv17]
--   88R legiscan-1323011 HB2899 2023-05-10 0-1 -> 29-1 (1) [88RSJ05-10-F.HTM#rv68]
--   88R legiscan-1323012 HB2899 2023-05-10 0-1 -> 29-1 (1) [88RSJ05-10-F.HTM#rv67]
--   88R legiscan-1323676 HB2015 2023-05-11 0-1 -> 29-1 (2) [88RSJ05-11-F.HTM#rv30]
--   88R legiscan-1323677 HB2015 2023-05-11 0-1 -> 29-1 (2) [88RSJ05-11-F.HTM#rv29]
--   88R legiscan-1324531 HB4553 2023-05-12 0-1 -> 29-1 (2) [88RSJ05-12-F1.HTM#rv22]
--   88R legiscan-1324532 HB4553 2023-05-12 0-1 -> 29-1 (2) [88RSJ05-12-F1.HTM#rv21]
--   88R legiscan-1324535 HB3731 2023-05-12 0-1 -> 29-1 (2) [88RSJ05-12-F1.HTM#rv34]
--   88R legiscan-1324536 HB3731 2023-05-12 0-1 -> 29-1 (2) [88RSJ05-12-F1.HTM#rv33]
--   88R legiscan-1324550 HB1602 2023-05-12 0-1 -> 29-1 (2) [88RSJ05-12-F1.HTM#rv14]
--   88R legiscan-1324551 HB1602 2023-05-12 0-1 -> 29-1 (2) [88RSJ05-12-F1.HTM#rv13]
--   88R legiscan-1324623 HB567 2023-05-12 0-1 -> 29-1 (2) [88RSJ05-12-F1.HTM#rv47]
--   88R legiscan-1324624 HB567 2023-05-12 0-1 -> 29-1 (2) [88RSJ05-12-F1.HTM#rv46]
--   88R legiscan-1324735 HB3647 2023-05-12 0-1 -> 29-1 (1) [88RSJ05-12-F1.HTM#rv25]
--   88R legiscan-1325558 HB367 2023-05-15 0-1 -> 30-1 (1) [88RSJ05-15-F.HTM#rv40]
--   88R legiscan-1325559 HB367 2023-05-15 0-1 -> 30-1 (1) [88RSJ05-15-F.HTM#rv39]
--   88R legiscan-1325614 SB2428 2023-05-15 0-1 -> 30-1 (1) [88RSJ05-15-F.HTM#rv20]
--   88R legiscan-1325615 SB2428 2023-05-15 0-1 -> 30-1 (1) [88RSJ05-15-F.HTM#rv19]
--   88R legiscan-1325686 HB1297 2023-05-15 0-1 -> 30-1 (1) [88RSJ05-15-F.HTM#rv100]
--   88R legiscan-1325687 HB1297 2023-05-15 0-1 -> 30-1 (1) [88RSJ05-15-F.HTM#rv99]
--   88R legiscan-1325989 HB1442 2023-05-15 0-1 -> 30-1 (1) [88RSJ05-15-F.HTM#rv64]
--   88R legiscan-1325990 HB1442 2023-05-15 0-1 -> 30-1 (1) [88RSJ05-15-F.HTM#rv63]
--   88R legiscan-1326251 HB4443 2023-05-16 0-1 -> 30-1 (1) [88RSJ05-16-F.HTM#rv83]
--   88R legiscan-1326268 HB6 2023-05-16 0-1 -> 30-1 (1) [88RSJ05-16-F.HTM#rv113]
--   88R legiscan-1326269 HB6 2023-05-16 0-1 -> 30-1 (1) [88RSJ05-16-F.HTM#rv112]
--   88R legiscan-1326631 HB1959 2023-05-16 0-1 -> 30-1 (1) [88RSJ05-16-F.HTM#rv66]
--   88R legiscan-1326853 HB4700 2023-05-16 0-1 -> 30-1 (1) [88RSJ05-16-F.HTM#rv70]
--   88R legiscan-1327149 HB4443 2023-05-16 0-1 -> 30-1 (1) [88RSJ05-16-F.HTM#rv82]
--   88R legiscan-1327684 HB3599 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv2]
--   88R legiscan-1327685 HB3599 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv1]
--   88R legiscan-1327696 HB3223 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv74]
--   88R legiscan-1327697 HB3223 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv73]
--   88R legiscan-1327712 HB4141 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv80]
--   88R legiscan-1327713 HB4141 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv79]
--   88R legiscan-1328753 HB3096 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv36]
--   88R legiscan-1328754 HB3096 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv35]
--   88R legiscan-1328958 SB2102 2023-05-17 0-1 -> 30-1 (1) [88RSJ05-17-F.HTM#rv97]
--   88R legiscan-1329353 HB4034 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv62]
--   88R legiscan-1329354 HB4034 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv61]
--   88R legiscan-1329392 HB9 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv34]
--   88R legiscan-1329393 HB9 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv33]
--   88R legiscan-1329458 HB1631 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv78]
--   88R legiscan-1329459 HB1631 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv77]
--   88R legiscan-1329470 HJR125 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv36]
--   88R legiscan-1329471 HJR125 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv35]
--   88R legiscan-1329477 HB639 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv45]
--   88R legiscan-1329488 HB2660 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv76]
--   88R legiscan-1329489 HB2660 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv75]
--   88R legiscan-1329497 HB2194 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv48]
--   88R legiscan-1329498 HB2194 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv47]
--   88R legiscan-1329548 HB4906 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv28]
--   88R legiscan-1329549 HB4906 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv27]
--   88R legiscan-1329552 HB671 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv38]
--   88R legiscan-1329553 HB671 2023-05-18 0-1 -> 30-1 (1) [88RSJ05-18-F.HTM#rv37]
--   88R legiscan-1329688 HB3485 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv115]
--   88R legiscan-1329689 HB3485 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv114]
--   88R legiscan-1329720 HB3697 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv147]
--   88R legiscan-1329721 HB3697 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv146]
--   88R legiscan-1329762 HB4128 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv104]
--   88R legiscan-1329792 HB471 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv10]
--   88R legiscan-1329793 HB471 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv9]
--   88R legiscan-1329848 HB3288 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv24]
--   88R legiscan-1329849 HB3288 2023-05-19 0-1 -> 30-1 (1) [88RSJ05-19-F.HTM#rv23]
--   88R legiscan-1330371 HB711 2023-05-21 0-1 -> 30-1 (1) [88RSJ05-21-F.HTM#rv46]
--   88R legiscan-1330372 HB711 2023-05-21 0-1 -> 30-1 (1) [88RSJ05-21-F.HTM#rv45]
--   88R legiscan-1330934 HB3956 2023-05-21 0-1 -> 30-1 (1) [88RSJ05-21-F.HTM#rv52]
--   88R legiscan-1330935 HB3956 2023-05-21 0-1 -> 30-1 (1) [88RSJ05-21-F.HTM#rv51]
--   88R legiscan-1332400 HB617 2023-05-22 0-1 -> 30-1 (1) [88RSJ05-22-F.HTM#rv33]
--   88R legiscan-1332401 HB617 2023-05-22 0-1 -> 30-1 (1) [88RSJ05-22-F.HTM#rv32]
--   88R legiscan-1332721 HB4087 2023-05-22 0-1 -> 30-1 (1) [88RSJ05-22-F.HTM#rv63]
--   88R legiscan-1332722 HB4087 2023-05-22 0-1 -> 30-1 (1) [88RSJ05-22-F.HTM#rv62]
--   88R legiscan-1332744 HB3224 2023-05-22 0-1 -> 30-1 (1) [88RSJ05-22-F.HTM#rv37]
--   88R legiscan-1332745 HB3224 2023-05-22 0-1 -> 30-1 (1) [88RSJ05-22-F.HTM#rv36]
--   88R legiscan-1332888 HB3130 2023-05-22 0-1 -> 30-1 (1) [88RSJ05-22-F.HTM#rv17]
--   88R legiscan-1332889 HB3130 2023-05-22 0-1 -> 30-1 (1) [88RSJ05-22-F.HTM#rv16]
--   88R legiscan-1334037 HB4835 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv90]
--   88R legiscan-1334038 HB4835 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv89]
--   88R legiscan-1334080 HB4843 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv82]
--   88R legiscan-1334081 HB4843 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv81]
--   88R legiscan-1334087 HB2478 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv64]
--   88R legiscan-1334088 HB2478 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv63]
--   88R legiscan-1334109 HB1590 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv76]
--   88R legiscan-1334110 HB1590 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv75]
--   88R legiscan-1334111 HB4997 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv27]
--   88R legiscan-1334112 HB4997 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv26]
--   88R legiscan-1334115 HB4256 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv20]
--   88R legiscan-1334116 HB4256 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv19]
--   88R legiscan-1334130 HB3456 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv104]
--   88R legiscan-1334131 HB3456 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv103]
--   88R legiscan-1334140 HB4635 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv118]
--   88R legiscan-1334141 HB4635 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv117]
--   88R legiscan-1334213 HB2488 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv106]
--   88R legiscan-1334214 HB2488 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv105]
--   88R legiscan-1334221 HB299 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv86]
--   88R legiscan-1334222 HB299 2023-05-23 0-1 -> 30-1 (1) [88RSJ05-23-F1.HTM#rv85]
--   88R legiscan-1334529 HB5202 2023-05-24 0-1 -> 30-1 (1) [88RSJ05-23-F.HTM#rv19]
--   88R legiscan-1334649 HB1432 2023-05-24 0-1 -> 30-1 (1) [88RSJ05-24-F1.HTM#rv14]
--   88R legiscan-1334650 HB1432 2023-05-24 0-1 -> 30-1 (1) [88RSJ05-24-F1.HTM#rv13]
--   88R legiscan-1334660 HB2285 2023-05-24 0-1 -> 30-1 (1) [88RSJ05-24-F1.HTM#rv8]
--   88R legiscan-1334684 HB1998 2023-05-24 0-1 -> 30-1 (1) [88RSJ05-24-F1.HTM#rv6]
--   88R legiscan-1334685 HB1998 2023-05-24 0-1 -> 30-1 (1) [88RSJ05-24-F1.HTM#rv5]
--   88R legiscan-1334854 HB4183 2023-05-24 0-1 -> 29-1 (2) [88RSJ05-24-F.HTM#rv52]
--   88R legiscan-1334855 HB4183 2023-05-24 0-1 -> 29-1 (2) [88RSJ05-24-F.HTM#rv51]
--   88R legiscan-1334941 HB114 2023-05-24 0-1 -> 29-1 (2) [88RSJ05-24-F.HTM#rv36]
--   88R legiscan-1334942 HB114 2023-05-24 0-1 -> 29-1 (2) [88RSJ05-24-F.HTM#rv35]
--   88R legiscan-1336676 SB386 2023-05-25 0-1 -> 30-1 (1) [88RSJ05-25-F.HTM#rv27]
--   88R legiscan-1340235 SR658 2023-05-26 0-1 -> 30-1 (1) [88RSJ05-26-F.HTM#rv1]
--   88R legiscan-1340612 HB1595 2023-05-27 0-1 -> 30-1 (1) [88RSJ05-27-F.HTM#rv23]
--   88R legiscan-1340803 HJR3 2023-05-27 0-1 -> 30-1 (1) [88RSJ05-27-F.HTM#rv22]
--   88R legiscan-1340940 SB1098 2023-05-27 0-1 -> 30-1 (1) [88RSJ05-27-F.HTM#rv10]
--   88R legiscan-1343324 HJR125 2023-05-28 0-1 -> 30-1 (1) [88RSJ05-28-F.HTM#rv40]
--   88R legiscan-1343374 HB4635 2023-05-28 0-1 -> 30-1 (1) [88RSJ05-28-F.HTM#rv9]
--   88R legiscan-1343566 HB4443 2023-05-28 0-1 -> 30-1 (1) [88RSJ05-28-F.HTM#rv21]
--   88R legiscan-1345239 HB2285 2023-05-24 0-1 -> 30-1 (1) [88RSJ05-24-F1.HTM#rv7]
--   88R legiscan-1345340 HB5202 2023-05-24 0-1 -> 30-1 (1) [88RSJ05-23-F.HTM#rv18]
--   89R legiscan-1516381 SB293 2025-03-12 0-1 -> 30-1 (1) [89RSJ03-12-F.HTM#rv28]
--   89R legiscan-1516382 SB293 2025-03-12 0-1 -> 30-1 (1) [89RSJ03-12-F.HTM#rv27]
--   89R legiscan-1522101 SCR13 2025-03-19 0-1 -> 30-1 (1) [89RSJ03-19-F1.HTM#rv38]
--   89R legiscan-1528482 SB1198 2025-03-26 0-1 -> 30-1 (1) [89RSJ03-26-F.HTM#rv34]
--   89R legiscan-1531196 SB686 2025-03-31 0-1 -> 30-1 (1) [89RSJ03-31-F.HTM#rv32]
--   89R legiscan-1531197 SB686 2025-03-31 0-1 -> 30-1 (1) [89RSJ03-31-F.HTM#rv31]
--   89R legiscan-1531341 SB1697 2025-03-31 0-1 -> 29-1 (2) [89RSJ03-31-F.HTM#rv6]
--   89R legiscan-1531342 SB1697 2025-03-31 0-1 -> 29-1 (2) [89RSJ03-31-F.HTM#rv5]
--   89R legiscan-1531522 SJR57 2025-03-31 0-1 -> 29-1 (2) [89RSJ03-31-F.HTM#rv16]
--   89R legiscan-1531523 SJR57 2025-03-31 0-1 -> 29-1 (2) [89RSJ03-31-F.HTM#rv15]
--   89R legiscan-1533808 SB1021 2025-04-01 0-1 -> 30-1 (1) [89RSJ04-01-F1.HTM#rv22]
--   89R legiscan-1533809 SB1021 2025-04-01 0-1 -> 30-1 (1) [89RSJ04-01-F1.HTM#rv21]
--   89R legiscan-1538741 SB568 2025-04-07 0-1 -> 29-1 (2) [89RSJ04-07-F.HTM#rv2]
--   89R legiscan-1538832 SB1029 2025-04-07 0-1 -> 29-1 (2) [89RSJ04-07-F.HTM#rv10]
--   89R legiscan-1538833 SB1029 2025-04-07 0-1 -> 29-1 (2) [89RSJ04-07-F.HTM#rv9]
--   89R legiscan-1539016 SB1610 2025-04-07 0-1 -> 29-1 (2) [89RSJ04-07-F.HTM#rv26]
--   89R legiscan-1539017 SB1610 2025-04-07 0-1 -> 29-1 (2) [89RSJ04-07-F.HTM#rv25]
--   89R legiscan-1539411 SB568 2025-04-07 0-1 -> 29-1 (2) [89RSJ04-07-F.HTM#rv1]
--   89R legiscan-1542157 SB693 2025-04-09 0-1 -> 29-1 (1) [89RSJ04-09-F.HTM#rv40]
--   89R legiscan-1542158 SB693 2025-04-09 0-1 -> 29-1 (1) [89RSJ04-09-F.HTM#rv39]
--   89R legiscan-1542355 SB1008 2025-04-09 0-1 -> 29-1 (2) [89RSJ04-09-F.HTM#rv44]
--   89R legiscan-1542356 SB1008 2025-04-09 0-1 -> 29-1 (2) [89RSJ04-09-F.HTM#rv43]
--   89R legiscan-1542374 SB1809 2025-04-09 0-1 -> 29-1 (2) [89RSJ04-09-F.HTM#rv12]
--   89R legiscan-1542375 SB1809 2025-04-09 0-1 -> 29-1 (2) [89RSJ04-09-F.HTM#rv11]
--   89R legiscan-1544855 SB365 2025-04-10 0-1 -> 29-1 (2) [89RSJ04-10-F1.HTM#rv38]
--   89R legiscan-1544856 SB365 2025-04-10 0-1 -> 29-1 (2) [89RSJ04-10-F1.HTM#rv37]
--   89R legiscan-1548149 SB1320 2025-04-14 0-1 -> 30-1 (1) [89RSJ04-14-F.HTM#rv12]
--   89R legiscan-1548150 SB1320 2025-04-14 0-1 -> 30-1 (1) [89RSJ04-14-F.HTM#rv11]
--   89R legiscan-1548209 SB326 2025-04-14 0-1 -> 29-2 (1) [89RSJ04-14-F.HTM#rv9]
--   89R legiscan-1548231 SB1567 2025-04-14 0-1 -> 30-1 (1) [89RSJ04-14-F.HTM#rv14]
--   89R legiscan-1548232 SB1567 2025-04-14 0-1 -> 30-1 (1) [89RSJ04-14-F.HTM#rv13]
--   89R legiscan-1548529 SB605 2025-04-14 0-1 -> 30-1 (1) [89RSJ04-14-F.HTM#rv15]
--   89R legiscan-1550513 SB2425 2025-04-16 0-1 -> 30-1 (1) [89RSJ04-16-F1.HTM#rv20]
--   89R legiscan-1550514 SB2425 2025-04-16 0-1 -> 30-1 (1) [89RSJ04-16-F1.HTM#rv19]
--   89R legiscan-1550594 SB1806 2025-04-16 0-1 -> 30-1 (1) [89RSJ04-16-F1.HTM#rv14]
--   89R legiscan-1550595 SB1806 2025-04-16 0-1 -> 30-1 (1) [89RSJ04-16-F1.HTM#rv13]
--   89R legiscan-1550609 SB2420 2025-04-16 0-1 -> 30-1 (1) [89RSJ04-16-F1.HTM#rv18]
--   89R legiscan-1550610 SB2420 2025-04-16 0-1 -> 30-1 (1) [89RSJ04-16-F1.HTM#rv17]
--   89R legiscan-1554205 SB2252 2025-04-22 0-1 -> 30-1 (1) [89RSJ04-22-F.HTM#rv45]
--   89R legiscan-1554206 SB2252 2025-04-22 0-1 -> 30-1 (1) [89RSJ04-22-F.HTM#rv44]
--   89R legiscan-1554665 SB1150 2025-04-22 0-1 -> 30-1 (1) [89RSJ04-22-F.HTM#rv37]
--   89R legiscan-1554666 SB1150 2025-04-22 0-1 -> 30-1 (1) [89RSJ04-22-F.HTM#rv36]
--   89R legiscan-1554682 SB1184 2025-04-22 0-1 -> 30-1 (1) [89RSJ04-22-F.HTM#rv39]
--   89R legiscan-1554683 SB1184 2025-04-22 0-1 -> 30-1 (1) [89RSJ04-22-F.HTM#rv38]
--   89R legiscan-1554943 SB217 2025-04-22 0-1 -> 30-1 (1) [89RSJ04-22-F.HTM#rv59]
--   89R legiscan-1554944 SB217 2025-04-22 0-1 -> 30-1 (1) [89RSJ04-22-F.HTM#rv58]
--   89R legiscan-1555680 SB826 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv19]
--   89R legiscan-1555681 SB826 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv18]
--   89R legiscan-1555823 SB2626 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv54]
--   89R legiscan-1555824 SB2626 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv53]
--   89R legiscan-1556013 SB2024 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv27]
--   89R legiscan-1556222 SB23 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv6]
--   89R legiscan-1556223 SB23 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv5]
--   89R legiscan-1556262 SB844 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv56]
--   89R legiscan-1556263 SB844 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv55]
--   89R legiscan-1556279 SB957 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv52]
--   89R legiscan-1556280 SB957 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv51]
--   89R legiscan-1556932 SB2024 2025-04-23 0-1 -> 30-1 (1) [89RSJ04-23-F.HTM#rv26]
--   89R legiscan-1557134 SB1349 2025-04-24 0-1 -> 30-1 (1) [89RSJ04-24-F1.HTM#rv10]
--   89R legiscan-1557453 SB843 2025-04-24 0-1 -> 30-1 (1) [89RSJ04-24-F1.HTM#rv27]
--   89R legiscan-1557454 SB843 2025-04-24 0-1 -> 30-1 (1) [89RSJ04-24-F1.HTM#rv26]
--   89R legiscan-1557830 SB1577 2025-04-16 0-1 -> 30-1 (1) [89RSJ04-16-F1.HTM#rv60]
--   89R legiscan-1557831 SB1577 2025-04-16 0-1 -> 30-1 (1) [89RSJ04-16-F1.HTM#rv59]
--   89R legiscan-1559563 SB1558 2025-04-28 0-1 -> 30-1 (1) [89RSJ04-28-F.HTM#rv10]
--   89R legiscan-1559564 SB1558 2025-04-28 0-1 -> 30-1 (1) [89RSJ04-28-F.HTM#rv9]
--   89R legiscan-1561337 SB2623 2025-04-29 0-1 -> 30-1 (1) [89RSJ04-29-F.HTM#rv72]
--   89R legiscan-1561338 SB2623 2025-04-29 0-1 -> 30-1 (1) [89RSJ04-29-F.HTM#rv71]
--   89R legiscan-1561376 SB2314 2025-04-29 0-1 -> 30-1 (1) [89RSJ04-29-F.HTM#rv45]
--   89R legiscan-1561377 SB2314 2025-04-29 0-1 -> 30-1 (1) [89RSJ04-29-F.HTM#rv44]
--   89R legiscan-1561407 SB1137 2025-04-29 0-1 -> 30-1 (1) [89RSJ04-29-F.HTM#rv39]
--   89R legiscan-1561408 SB1137 2025-04-29 0-1 -> 30-1 (1) [89RSJ04-29-F.HTM#rv38]
--   89R legiscan-1561441 SB647 2025-04-29 0-1 -> 29-1 (2) [89RSJ04-29-F.HTM#rv66]
--   89R legiscan-1561442 SB647 2025-04-29 0-1 -> 29-1 (2) [89RSJ04-29-F.HTM#rv65]
--   89R legiscan-1561466 SB482 2025-04-29 0-1 -> 30-1 (1) [89RSJ04-29-F.HTM#rv61]
--   89R legiscan-1561467 SB482 2025-04-29 0-1 -> 30-1 (1) [89RSJ04-29-F.HTM#rv60]
--   89R legiscan-1563208 SB1980 2025-04-30 0-1 -> 30-1 (1) [89RSJ04-30-F1.HTM#rv47]
--   89R legiscan-1563209 SB1980 2025-04-30 0-1 -> 30-1 (1) [89RSJ04-30-F1.HTM#rv46]
--   89R legiscan-1563210 SB1049 2025-04-30 0-1 -> 30-1 (1) [89RSJ04-30-F1.HTM#rv36]
--   89R legiscan-1563211 SB1049 2025-04-30 0-1 -> 30-1 (1) [89RSJ04-30-F1.HTM#rv35]
--   89R legiscan-1563278 SB2807 2025-04-30 0-1 -> 30-1 (1) [89RSJ04-30-F1.HTM#rv106]
--   89R legiscan-1563279 SB2807 2025-04-30 0-1 -> 30-1 (1) [89RSJ04-30-F1.HTM#rv105]
--   89R legiscan-1563291 SB1383 2025-04-30 0-1 -> 30-1 (1) [89RSJ04-30-F1.HTM#rv38]
--   89R legiscan-1563292 SB1383 2025-04-30 0-1 -> 30-1 (1) [89RSJ04-30-F1.HTM#rv37]
--   89R legiscan-1564081 SB2695 2025-05-01 0-1 -> 30-1 (1) [89RSJ05-01-F.HTM#rv24]
--   89R legiscan-1564082 SB2695 2025-05-01 0-1 -> 30-1 (1) [89RSJ05-01-F.HTM#rv23]
--   89R legiscan-1565539 SB1806 2025-05-05 0-1 -> 30-1 (1) [89RSJ05-05-F.HTM#rv63]
--   89R legiscan-1565638 SB2480 2025-05-05 0-1 -> 30-1 (1) [89RSJ05-05-F.HTM#rv36]
--   89R legiscan-1565639 SB2480 2025-05-05 0-1 -> 30-1 (1) [89RSJ05-05-F.HTM#rv35]
--   89R legiscan-1566070 SB1585 2025-05-05 0-1 -> 30-1 (1) [89RSJ05-05-F.HTM#rv38]
--   89R legiscan-1566071 SB1585 2025-05-05 0-1 -> 30-1 (1) [89RSJ05-05-F.HTM#rv37]
--   89R legiscan-1566168 SB2199 2025-05-06 0-1 -> 30-1 (1) [89RSJ05-06-F.HTM#rv2]
--   89R legiscan-1566169 SB2199 2025-05-06 0-1 -> 30-1 (1) [89RSJ05-06-F.HTM#rv1]
--   89R legiscan-1566363 SB1012 2025-05-06 0-1 -> 30-1 (1) [89RSJ05-06-F.HTM#rv12]
--   89R legiscan-1566364 SB1012 2025-05-06 0-1 -> 30-1 (1) [89RSJ05-06-F.HTM#rv11]
--   89R legiscan-1566764 SB456 2025-05-06 0-1 -> 30-1 (1) [89RSJ05-06-F.HTM#rv48]
--   89R legiscan-1566765 SB456 2025-05-06 0-1 -> 30-1 (1) [89RSJ05-06-F.HTM#rv47]
--   89R legiscan-1568105 SB1212 2025-05-07 0-1 -> 30-1 (1) [89RSJ05-07-F.HTM#rv22]
--   89R legiscan-1568106 SB1212 2025-05-07 0-1 -> 30-1 (1) [89RSJ05-07-F.HTM#rv21]
--   89R legiscan-1568113 SB1588 2025-05-07 0-1 -> 30-1 (1) [89RSJ05-07-F.HTM#rv10]
--   89R legiscan-1568114 SB1588 2025-05-07 0-1 -> 30-1 (1) [89RSJ05-07-F.HTM#rv9]
--   89R legiscan-1568311 SB1525 2025-05-07 0-1 -> 30-1 (1) [89RSJ05-07-F.HTM#rv18]
--   89R legiscan-1568312 SB1525 2025-05-07 0-1 -> 30-1 (1) [89RSJ05-07-F.HTM#rv17]
--   89R legiscan-1568722 SB571 2025-05-08 0-1 -> 30-1 (1) [89RSJ05-08-F1.HTM#rv8]
--   89R legiscan-1568723 SB571 2025-05-08 0-1 -> 30-1 (1) [89RSJ05-08-F1.HTM#rv7]
--   89R legiscan-1568819 SB2782 2025-05-08 0-1 -> 30-1 (1) [89RSJ05-08-F1.HTM#rv59]
--   89R legiscan-1568820 SB2782 2025-05-08 0-1 -> 30-1 (1) [89RSJ05-08-F1.HTM#rv58]
--   89R legiscan-1568983 HB1399 2025-05-09 0-1 -> 30-1 (1) [89RSJ05-09-F.HTM#rv12]
--   89R legiscan-1568984 HB1399 2025-05-09 0-1 -> 30-1 (1) [89RSJ05-09-F.HTM#rv11]
--   89R legiscan-1568999 HB2018 2025-05-09 0-1 -> 30-1 (1) [89RSJ05-09-F.HTM#rv22]
--   89R legiscan-1569000 HB2018 2025-05-09 0-1 -> 30-1 (1) [89RSJ05-09-F.HTM#rv21]
--   89R legiscan-1569016 HB166 2025-05-09 0-1 -> 30-1 (1) [89RSJ05-09-F.HTM#rv5]
--   89R legiscan-1569030 HJR99 2025-05-09 0-1 -> 30-1 (1) [89RSJ05-09-F.HTM#rv10]
--   89R legiscan-1569031 HJR99 2025-05-09 0-1 -> 30-1 (1) [89RSJ05-09-F.HTM#rv9]
--   89R legiscan-1570231 SB1723 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv104]
--   89R legiscan-1570232 SB1723 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv103]
--   89R legiscan-1570289 SB2794 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv82]
--   89R legiscan-1570290 SB2794 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv81]
--   89R legiscan-1570298 SB2203 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv16]
--   89R legiscan-1570299 SB2203 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv15]
--   89R legiscan-1570366 SB1400 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv24]
--   89R legiscan-1570367 SB1400 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv23]
--   89R legiscan-1570393 SB466 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv36]
--   89R legiscan-1570394 SB466 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv35]
--   89R legiscan-1570404 SB2017 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv20]
--   89R legiscan-1570405 SB2017 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv19]
--   89R legiscan-1570468 SB2446 2025-05-13 0-1 -> 30-1 (1) [89RSJ05-13-F.HTM#rv42]
--   89R legiscan-1570469 SB2446 2025-05-13 0-1 -> 30-1 (1) [89RSJ05-13-F.HTM#rv41]
--   89R legiscan-1570478 HB2081 2025-05-13 0-1 -> 30-1 (1) [89RSJ05-13-F.HTM#rv6]
--   89R legiscan-1570479 HB2081 2025-05-13 0-1 -> 30-1 (1) [89RSJ05-13-F.HTM#rv5]
--   89R legiscan-1570523 SB1273 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv133]
--   89R legiscan-1570836 SB1946 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv48]
--   89R legiscan-1570837 SB1946 2025-05-12 0-1 -> 29-1 (2) [89RSJ05-12-F.HTM#rv47]
--   89R legiscan-1570863 SB1163 2025-05-13 0-1 -> 30-1 (1) [89RSJ05-13-F.HTM#rv38]
--   89R legiscan-1570864 SB1163 2025-05-13 0-1 -> 30-1 (1) [89RSJ05-13-F.HTM#rv37]
--   89R legiscan-1570905 SB2600 2025-05-13 0-1 -> 30-1 (1) [89RSJ05-13-F.HTM#rv30]
--   89R legiscan-1570906 SB2600 2025-05-13 0-1 -> 30-1 (1) [89RSJ05-13-F.HTM#rv29]
--   89R legiscan-1571692 HB21 2025-05-14 0-1 -> 30-1 (1) [89RSJ05-14-F.HTM#rv34]
--   89R legiscan-1571693 HB21 2025-05-14 0-1 -> 30-1 (1) [89RSJ05-14-F.HTM#rv33]
--   89R legiscan-1572323 HB1593 2025-05-15 0-1 -> 30-1 (1) [89RSJ05-15-F.HTM#rv4]
--   89R legiscan-1572324 HB1593 2025-05-15 0-1 -> 30-1 (1) [89RSJ05-15-F.HTM#rv3]
--   89R legiscan-1572448 SB2696 2025-05-15 0-1 -> 30-1 (1) [89RSJ05-15-F.HTM#rv12]
--   89R legiscan-1572449 SB2696 2025-05-15 0-1 -> 30-1 (1) [89RSJ05-15-F.HTM#rv11]
--   89R legiscan-1573361 HB4804 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv70]
--   89R legiscan-1573362 HB4804 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv69]
--   89R legiscan-1573431 HB2894 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv117]
--   89R legiscan-1573467 HB4885 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv112]
--   89R legiscan-1573468 HB4885 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv111]
--   89R legiscan-1573472 SB2969 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv86]
--   89R legiscan-1573473 SB2969 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv85]
--   89R legiscan-1573586 HB677 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv108]
--   89R legiscan-1573587 HB677 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv107]
--   89R legiscan-1573667 HB3041 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv102]
--   89R legiscan-1573668 HB3041 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv101]
--   89R legiscan-1573695 HB2029 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv12]
--   89R legiscan-1573696 HB2029 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv11]
--   89R legiscan-1573719 HB48 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv58]
--   89R legiscan-1573720 HB48 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv57]
--   89R legiscan-1573723 HB3560 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv56]
--   89R legiscan-1573724 HB3560 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv55]
--   89R legiscan-1573734 HB791 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv76]
--   89R legiscan-1573735 HB791 2025-05-19 0-1 -> 30-1 (1) [89RSJ05-19-F.HTM#rv75]
--   89R legiscan-1574539 HB923 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv58]
--   89R legiscan-1574540 HB923 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv57]
--   89R legiscan-1574625 HB4783 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv52]
--   89R legiscan-1574626 HB4783 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv51]
--   89R legiscan-1574720 HB132 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv16]
--   89R legiscan-1574721 HB132 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv15]
--   89R legiscan-1574726 HB5342 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv7]
--   89R legiscan-1574773 HB4850 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv84]
--   89R legiscan-1575031 HB4850 2025-05-20 0-1 -> 30-1 (1) [89RSJ05-20-F.HTM#rv83]
--   89R legiscan-1575434 HB1584 2025-05-21 0-1 -> 30-1 (1) [89RSJ05-21-F.HTM#rv60]
--   89R legiscan-1575435 HB1584 2025-05-21 0-1 -> 30-1 (1) [89RSJ05-21-F.HTM#rv59]
--   89R legiscan-1575546 SB1383 2025-05-21 0-1 -> 30-1 (1) [89RSJ05-21-F.HTM#rv74]
--   89R legiscan-1575658 HB762 2025-05-21 0-1 -> 30-1 (1) [89RSJ05-21-F.HTM#rv78]
--   89R legiscan-1575666 HB2340 2025-05-21 0-1 -> 30-1 (1) [89RSJ05-21-F.HTM#rv67]
--   89R legiscan-1575704 HB4809 2025-05-21 0-1 -> 30-1 (1) [89RSJ05-21-F.HTM#rv56]
--   89R legiscan-1575705 HB4809 2025-05-21 0-1 -> 30-1 (1) [89RSJ05-21-F.HTM#rv55]
--   89R legiscan-1576978 HB2467 2025-05-22 0-1 -> 30-1 (1) [89RSJ05-22-F.HTM#rv2]
--   89R legiscan-1576979 HB2467 2025-05-22 0-1 -> 30-1 (1) [89RSJ05-22-F.HTM#rv1]
--   89R legiscan-1577987 HB3800 2025-05-22 0-1 -> 30-1 (1) [89RSJ05-22-F.HTM#rv18]
--   89R legiscan-1577988 HB3800 2025-05-22 0-1 -> 30-1 (1) [89RSJ05-22-F.HTM#rv17]
--   89R legiscan-1578169 HB5246 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv66]
--   89R legiscan-1578170 HB5246 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv65]
--   89R legiscan-1578179 HB4413 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv18]
--   89R legiscan-1578180 HB4413 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv17]
--   89R legiscan-1578193 HB2492 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv4]
--   89R legiscan-1578194 HB2492 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv3]
--   89R legiscan-1578201 HB2001 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv78]
--   89R legiscan-1578202 HB2001 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv77]
--   89R legiscan-1578205 HB2402 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv34]
--   89R legiscan-1578215 HB1024 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv50]
--   89R legiscan-1578216 HB1024 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv49]
--   89R legiscan-1578229 HB4996 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv94]
--   89R legiscan-1578230 HB4996 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv93]
--   89R legiscan-1578421 HB3062 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv165]
--   89R legiscan-1578422 HB3062 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv164]
--   89R legiscan-1578457 HB3250 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv147]
--   89R legiscan-1578458 HB3250 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv146]
--   89R legiscan-1578483 HB3071 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv88]
--   89R legiscan-1578484 HB3071 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv87]
--   89R legiscan-1578493 HB1732 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv71]
--   89R legiscan-1578494 HB1732 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv70]
--   89R legiscan-1578496 HB43 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv64]
--   89R legiscan-1578497 HB43 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv63]
--   89R legiscan-1578506 HB3214 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv54]
--   89R legiscan-1578507 HB3214 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv53]
--   89R legiscan-1578522 HB4903 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv167]
--   89R legiscan-1578523 HB4903 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv166]
--   89R legiscan-1578574 HB2310 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv56]
--   89R legiscan-1578575 HB2310 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv55]
--   89R legiscan-1578598 HB103 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv157]
--   89R legiscan-1578599 HB103 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv156]
--   89R legiscan-1578600 HB413 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv116]
--   89R legiscan-1578601 HB413 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv115]
--   89R legiscan-1578677 HB5693 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv66]
--   89R legiscan-1578678 HB5693 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv65]
--   89R legiscan-1578685 HB1562 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv2]
--   89R legiscan-1578686 HB1562 2025-05-25 0-1 -> 30-1 (1) [89RSJ05-25-F.HTM#rv1]
--   89R legiscan-1578708 HB2402 2025-05-23 0-1 -> 30-1 (1) [89RSJ05-23-F.HTM#rv33]
--   89R legiscan-1579555 HB2038 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv91]
--   89R legiscan-1579556 HB2038 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv90]
--   89R legiscan-1579596 HB2427 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv99]
--   89R legiscan-1579597 HB2427 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv98]
--   89R legiscan-1579618 HB26 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv79]
--   89R legiscan-1579643 HB2593 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv163]
--   89R legiscan-1579644 HB2593 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv162]
--   89R legiscan-1579646 HB2306 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv61]
--   89R legiscan-1579675 HB4486 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv37]
--   89R legiscan-1579676 HB4486 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv36]
--   89R legiscan-1579689 HB3928 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv47]
--   89R legiscan-1579690 HB3928 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv46]
--   89R legiscan-1579703 HB4281 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv49]
--   89R legiscan-1579704 HB4281 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv48]
--   89R legiscan-1579735 HB2818 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv183]
--   89R legiscan-1579736 HB2818 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv182]
--   89R legiscan-1579931 HB5308 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv105]
--   89R legiscan-1579932 HB5308 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv104]
--   89R legiscan-1581014 HB4134 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv152]
--   89R legiscan-1581015 HB4134 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv151]
--   89R legiscan-1581049 HB3057 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv99]
--   89R legiscan-1581050 HB3057 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv98]
--   89R legiscan-1581065 HB4211 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv81]
--   89R legiscan-1581066 HB4211 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv80]
--   89R legiscan-1581180 HB3372 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv107]
--   89R legiscan-1581217 HB3812 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv69]
--   89R legiscan-1581218 HB3812 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv68]
--   89R legiscan-1581237 HB4623 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv111]
--   89R legiscan-1581238 HB4623 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv110]
--   89R legiscan-1581278 HB1690 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv144]
--   89R legiscan-1581279 HB1690 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv143]
--   89R legiscan-1581317 HB5629 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv121]
--   89R legiscan-1581318 HB5629 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv120]
--   89R legiscan-1581323 HB42 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv87]
--   89R legiscan-1581324 HB42 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv86]
--   89R legiscan-1581433 HB4134 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv152]
--   89R legiscan-1581434 HB4134 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv151]
--   89R legiscan-1581459 HB3057 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv99]
--   89R legiscan-1581460 HB3057 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv98]
--   89R legiscan-1581470 HB4211 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv81]
--   89R legiscan-1581471 HB4211 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv80]
--   89R legiscan-1581822 HB2240 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv61]
--   89R legiscan-1581823 HB2240 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv60]
--   89R legiscan-1582372 HB2757 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv89]
--   89R legiscan-1582386 HB2488 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv39]
--   89R legiscan-1582387 HB2488 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv38]
--   89R legiscan-1582434 HB1532 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv91]
--   89R legiscan-1582534 HB4144 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv66]
--   89R legiscan-1582542 HB121 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv75]
--   89R legiscan-1582545 HB4848 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv95]
--   89R legiscan-1582572 HB2217 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv77]
--   89R legiscan-1582679 SB1621 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv9]
--   89R legiscan-1582680 HB2655 2025-05-28 0-1 -> 30-1 (1) [89RSJ05-28-F.HTM#rv73]
--   89R legiscan-1582925 HB4690 2025-05-29 0-1 -> 30-1 (1) [89RSJ05-29-F.HTM#rv15]
--   89R legiscan-1582926 HB4690 2025-05-29 0-1 -> 30-1 (1) [89RSJ05-29-F.HTM#rv14]
--   89R legiscan-1582973 SB23 2025-05-29 0-1 -> 30-1 (1) [89RSJ05-29-F.HTM#rv2]
--   89R legiscan-1583934 SB1946 2025-05-30 0-1 -> 30-1 (1) [89RSJ05-30-F.HTM#rv53]
--   89R legiscan-1583937 SB785 2025-05-30 0-1 -> 30-1 (1) [89RSJ05-30-F.HTM#rv9]
--   89R legiscan-1583994 SB1567 2025-05-30 0-1 -> 30-1 (1) [89RSJ05-30-F.HTM#rv52]
--   89R legiscan-1584154 SB1198 2025-05-30 0-1 -> 30-1 (1) [89RSJ05-30-F.HTM#rv16]
--   89R legiscan-1584172 SB571 2025-05-30 0-1 -> 30-1 (1) [89RSJ05-30-F.HTM#rv33]
--   89R legiscan-1585465 HB3071 2025-05-31 0-1 -> 30-1 (1) [89RSJ05-31-F.HTM#rv29]
--   89R legiscan-1585493 SB568 2025-05-31 0-1 -> 30-1 (1) [89RSJ05-31-F.HTM#rv31]
--   89R legiscan-1587254 SB2024 2025-06-01 0-1 -> 30-1 (1) [89RSJ06-01-F.HTM#rv29]
--   89R legiscan-1587394 SB1610 2025-06-01 0-1 -> 30-1 (1) [89RSJ06-01-F.HTM#rv2]
--   89R legiscan-1588578 HB3372 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F1.HTM#rv105]
--   89R legiscan-1592105 HB119 2025-06-01 0-1 -> 30-1 (1) [89RSJ06-01-F.HTM#rv24]
--   89R legiscan-1594302 HB762 2025-05-21 0-1 -> 30-1 (1) [89RSJ05-21-F.HTM#rv77]
--   89R legiscan-1594714 HB2306 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv60]
--   89R legiscan-1596995 HB1690 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv144]
--   89R legiscan-1596996 HB1690 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv143]
--   89R legiscan-1598936 HB4623 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv111]
--   89R legiscan-1598937 HB4623 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv110]
--   89R legiscan-1598989 HB3812 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv69]
--   89R legiscan-1598990 HB3812 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv68]
--   89R legiscan-1599002 HB5629 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv121]
--   89R legiscan-1599003 HB5629 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv120]
--   89R legiscan-1599006 HB42 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv87]
--   89R legiscan-1599007 HB42 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv86]
--   89R legiscan-1599012 HB2240 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv61]
--   89R legiscan-1599013 HB2240 2025-05-27 0-1 -> 30-1 (1) [89RSJ05-27-F.HTM#rv60]
--   89R legiscan-1599019 HB26 2025-05-26 0-1 -> 30-1 (1) [89RSJ05-26-F.HTM#rv78]

BEGIN;

CREATE TEMP TABLE ca_0731_tally (id uuid PRIMARY KEY, rc text NOT NULL, old_yea int NOT NULL, old_nay int NOT NULL, new_yea int NOT NULL,
  new_nay int NOT NULL) ON COMMIT DROP;
INSERT INTO ca_0731_tally (id, rc, old_yea, old_nay, new_yea, new_nay) VALUES
  ('30bdbd1f-4ad9-4b86-9cc4-6ee7dbb3f6e1', 'legiscan-1277193', 0, 1, 29, 1),
  ('59f6c76f-e730-4cbe-82fb-924148620b3d', 'legiscan-1277193', 0, 1, 29, 1),
  ('cba6d2d8-cdea-4eea-b6ac-d6b2accc8c8a', 'legiscan-1277194', 0, 1, 29, 1),
  ('5da855a3-9fa1-4ece-bcbc-b1bf025abbac', 'legiscan-1277194', 0, 1, 29, 1),
  ('b3bf68d8-fbf7-468f-8ca2-84f75c24ef4d', 'legiscan-1278474', 0, 1, 29, 1),
  ('982062c9-9d2a-4bbb-b505-752a740fd64c', 'legiscan-1278474', 0, 1, 29, 1),
  ('5a00b851-d9d6-4b46-a34f-bf2f1ae52824', 'legiscan-1279288', 0, 1, 30, 1),
  ('0d76b7f2-7471-40c1-a46a-26d76aa2edde', 'legiscan-1279289', 0, 1, 30, 1),
  ('086d0100-6135-41cb-9400-730f4e07e30f', 'legiscan-1285778', 0, 1, 29, 1),
  ('7251ec11-e414-422e-a8dc-6a21a98041ae', 'legiscan-1285778', 0, 1, 29, 1),
  ('e93312ea-d61e-49c2-8b33-5831c908cf14', 'legiscan-1286079', 0, 1, 29, 1),
  ('1ab5a76a-3fed-4feb-a20e-b3b704461164', 'legiscan-1286079', 0, 1, 29, 1),
  ('b44f5032-a2a4-4316-97f9-8c5ebfee8f23', 'legiscan-1287004', 0, 1, 29, 1),
  ('2a3159a9-4ea5-406b-aeae-93594f05c2db', 'legiscan-1287004', 0, 1, 29, 1),
  ('517946b3-9ec7-4468-9d48-eb0c24601fc3', 'legiscan-1287005', 0, 1, 29, 1),
  ('a4820497-8ad4-4fb3-a2f7-b302b358cacc', 'legiscan-1287005', 0, 1, 29, 1),
  ('b3a9483f-4f79-41a9-8619-ec3fd906a8e2', 'legiscan-1288970', 0, 1, 30, 1),
  ('c542a4cf-0291-4265-acca-634d1ac1396a', 'legiscan-1288971', 0, 1, 30, 1),
  ('86cbe0c7-d531-4733-b955-a74cb89a52ee', 'legiscan-1288973', 0, 1, 30, 1),
  ('e199164b-c29e-4c16-8682-8a9e349f2436', 'legiscan-1290512', 0, 1, 30, 1),
  ('2f4f321b-1f48-421a-a686-9e6f05eeb63b', 'legiscan-1290513', 0, 1, 30, 1),
  ('5e2b65a8-2a1c-485f-ac78-ae32b5bc0405', 'legiscan-1291869', 0, 1, 29, 1),
  ('34684ab0-713b-454d-b98a-46902a5024b4', 'legiscan-1291869', 0, 1, 29, 1),
  ('636ef06d-1bb6-4d74-af5b-d76ec53f5816', 'legiscan-1291870', 0, 1, 29, 1),
  ('c753ffc6-44dc-4d26-afe0-e0d18d8298bb', 'legiscan-1291870', 0, 1, 29, 1),
  ('81e63681-4deb-49a5-b178-6d850f41fa41', 'legiscan-1293009', 0, 1, 30, 1),
  ('ac2bf158-5e65-45ea-be09-89feefa82101', 'legiscan-1294406', 0, 1, 30, 1),
  ('434d0f01-96b3-465e-89da-e77f20f410cb', 'legiscan-1294407', 0, 1, 30, 1),
  ('28055439-e537-4d09-b0c1-b2fd158e4bdd', 'legiscan-1294575', 0, 1, 30, 1),
  ('00a11ff1-eb0f-432e-bb09-ae42e327ba6f', 'legiscan-1294576', 0, 1, 30, 1),
  ('b587e07b-687f-44de-b879-1c76e4272530', 'legiscan-1294632', 0, 1, 30, 1),
  ('c10780d8-98ef-46b5-be76-1dc5481f5ae6', 'legiscan-1294633', 0, 1, 30, 1),
  ('4251f6bc-115b-4f7d-b0ab-a012e886e045', 'legiscan-1294664', 0, 1, 30, 1),
  ('f326850f-e48e-47e4-9017-d9bb44724f83', 'legiscan-1298135', 0, 1, 30, 1),
  ('fdf8da68-4553-40bf-beda-4546d949b63f', 'legiscan-1298136', 0, 1, 30, 1),
  ('746a8061-f8d5-4bb3-93ef-83d9e1c496a6', 'legiscan-1298140', 0, 1, 30, 1),
  ('d8e1a272-03e4-48fe-aa6e-e9d00e63cda7', 'legiscan-1298141', 0, 1, 30, 1),
  ('62ad5084-2446-406f-95d0-9178a73d6112', 'legiscan-1298154', 0, 1, 30, 1),
  ('7b8be4cc-ff42-4fb6-b7c2-d6233f7c5d9c', 'legiscan-1298155', 0, 1, 30, 1),
  ('f565b95c-0503-43fc-af39-a1171ea0464c', 'legiscan-1298537', 0, 1, 30, 1),
  ('4e865002-f852-4f6f-93b9-6627e7673975', 'legiscan-1298538', 0, 1, 30, 1),
  ('d0765afa-ba8a-40b1-8e44-daff68b2a136', 'legiscan-1302446', 0, 1, 30, 1),
  ('ccd543ba-79c0-4c2b-994b-3a298c3e4b27', 'legiscan-1302447', 0, 1, 30, 1),
  ('7b4e0c0a-10df-43d2-bf3e-4d6e8bdc3feb', 'legiscan-1302766', 0, 1, 30, 1),
  ('adbe0605-fb89-4b8e-84b1-69dcfdc50585', 'legiscan-1302767', 0, 1, 30, 1),
  ('d6e817e0-c704-434a-9055-5f7b900b0d9a', 'legiscan-1302853', 0, 1, 30, 1),
  ('ec2334a3-217f-42cf-bd44-7de11a3392da', 'legiscan-1302854', 0, 1, 30, 1),
  ('0ed9c79e-283c-4a22-b495-c82f1da1162d', 'legiscan-1303852', 0, 1, 30, 1),
  ('efbf1b2a-351b-40bc-a0f7-3d6b4ed7eb39', 'legiscan-1303853', 0, 1, 30, 1),
  ('8dade6f7-260e-4707-868d-da0bf1d6ef5e', 'legiscan-1303860', 0, 1, 30, 1),
  ('daade695-9d9a-4ec6-99f0-4af73e5c1955', 'legiscan-1303861', 0, 1, 30, 1),
  ('69084154-3ebb-4c98-918b-880a3e89c161', 'legiscan-1304089', 0, 1, 30, 1),
  ('fa8ab9ff-db98-4b15-91d9-25f071f83b2a', 'legiscan-1304090', 0, 1, 30, 1),
  ('dd3e9168-8fca-45a0-8f49-1805046f12a8', 'legiscan-1304220', 0, 1, 30, 1),
  ('4dd45650-0536-4cbf-8736-afeebca90235', 'legiscan-1304221', 0, 1, 30, 1),
  ('a36b645a-ade9-4d04-8205-fd5e15f3bc0f', 'legiscan-1304480', 0, 1, 30, 1),
  ('a2bb7b49-e015-4316-8256-04de5c3808b6', 'legiscan-1304481', 0, 1, 30, 1),
  ('5f6f4150-badb-4b77-9ba3-cbc0ca60b370', 'legiscan-1305597', 0, 1, 30, 1),
  ('a84f95cc-e786-479c-bd52-b197da31f4df', 'legiscan-1305598', 0, 1, 30, 1),
  ('1560ad4f-42c9-4b92-837a-db12e38a2961', 'legiscan-1305669', 0, 1, 30, 1),
  ('fd31f036-a749-41c2-9ea0-572bf1b61c43', 'legiscan-1305670', 0, 1, 30, 1),
  ('d9a95676-ff0f-4102-94b9-bf91d5bc41f1', 'legiscan-1305685', 0, 1, 30, 1),
  ('cc2f7e17-63aa-4f2f-a658-20a86e627c79', 'legiscan-1305686', 0, 1, 30, 1),
  ('b2fb8204-8ca4-4929-a516-6cecfaf3c72a', 'legiscan-1308624', 0, 1, 29, 1),
  ('b843840f-ce6c-4919-9d42-1dcca65409b5', 'legiscan-1308624', 0, 1, 29, 1),
  ('24cd06cc-c626-49a4-baff-eaa41279db97', 'legiscan-1308625', 0, 1, 29, 1),
  ('957f0cad-d358-42ed-b505-58165ec4e00a', 'legiscan-1308625', 0, 1, 29, 1),
  ('f5278c91-8825-47c0-9c61-f75c790ff22c', 'legiscan-1309217', 0, 1, 29, 1),
  ('34e47912-3938-4f9b-af4e-ba8fc1e1f04c', 'legiscan-1309217', 0, 1, 29, 1),
  ('e1f0bb52-f0c7-44c9-9df5-19eee99e2e77', 'legiscan-1309218', 0, 1, 29, 1),
  ('fa8470e2-bf7d-4c83-980b-cfc0e80a5f9f', 'legiscan-1309218', 0, 1, 29, 1),
  ('dab47f19-8d22-40ae-9aef-0e187e0dc75d', 'legiscan-1310448', 0, 1, 29, 1),
  ('f5fd5745-cedf-4031-91be-e96d0db61413', 'legiscan-1310449', 0, 1, 29, 1),
  ('8e84f432-96a2-4f1c-b31f-616cfa47f301', 'legiscan-1310482', 0, 1, 29, 1),
  ('5e774607-ae82-408e-ab97-0875e411199a', 'legiscan-1310483', 0, 1, 29, 1),
  ('b4a0eccb-433d-4bb8-96f3-ad86cdbc0bec', 'legiscan-1310564', 0, 1, 29, 1),
  ('7fc861cc-2b97-4aed-8f22-d53d9edc2e32', 'legiscan-1310564', 0, 1, 29, 1),
  ('4ff65062-112a-426c-8d57-83577c88cabb', 'legiscan-1311511', 0, 1, 30, 1),
  ('b51137c5-b762-42c0-9757-3cabc87a9dfb', 'legiscan-1311512', 0, 1, 30, 1),
  ('33da3107-9836-41af-89fa-0ead7458fc66', 'legiscan-1311577', 0, 1, 30, 1),
  ('17262379-9582-466d-b598-0e2b9fe0f5bd', 'legiscan-1311578', 0, 1, 30, 1),
  ('ffdde2fd-72ef-41cd-be6f-7afac18bfef3', 'legiscan-1311581', 0, 1, 30, 1),
  ('3708ccb8-7ea7-4ae7-beae-2736bdb8026d', 'legiscan-1311582', 0, 1, 30, 1),
  ('28ca4aea-7a36-433c-9832-0868fdff384c', 'legiscan-1312026', 0, 1, 30, 1),
  ('7ff119bc-2998-4809-b2e5-bf531466b9df', 'legiscan-1312027', 0, 1, 30, 1),
  ('4ab44c5c-e638-40db-bc9a-c981f481ab15', 'legiscan-1315178', 0, 1, 30, 1),
  ('95dafd2d-ae83-415a-9c53-6a9036393588', 'legiscan-1315179', 0, 1, 30, 1),
  ('3332e5e4-4c18-4715-af05-d9384b0399f9', 'legiscan-1315291', 0, 1, 30, 1),
  ('9ee05e0e-53f1-456b-b7bd-c579a58b48e0', 'legiscan-1315292', 0, 1, 30, 1),
  ('ea697a01-dd46-4c3e-8b06-3fea6fa4141c', 'legiscan-1315386', 0, 1, 30, 1),
  ('cde75d4b-5bda-4c86-8270-b77203e0f17c', 'legiscan-1315387', 0, 1, 30, 1),
  ('184a833b-d50a-4aee-8f62-8617f525037c', 'legiscan-1315426', 0, 1, 30, 1),
  ('1bdf25cf-9395-4bde-913a-f2ff50c37b8c', 'legiscan-1315913', 0, 1, 30, 1),
  ('f6ed2999-c0a8-4052-b88e-7c0c360607d9', 'legiscan-1315914', 0, 1, 30, 1),
  ('c97aab99-9cb4-494f-abbc-73c2c826a76d', 'legiscan-1317022', 0, 1, 30, 1),
  ('c2dcbace-fdce-4105-b9be-cc01f48c44b8', 'legiscan-1317023', 0, 1, 30, 1),
  ('d56ab8e1-4deb-42c4-ab2e-59f9031b6161', 'legiscan-1317101', 0, 1, 30, 1),
  ('01555c0c-77c2-437f-a9db-c8924f0d261d', 'legiscan-1317102', 0, 1, 30, 1),
  ('6bf1b462-255d-4b65-a837-cc9d8362c428', 'legiscan-1318113', 0, 1, 30, 1),
  ('ff50f462-493f-4fd0-ba29-f21e94c1ca7d', 'legiscan-1318114', 0, 1, 30, 1),
  ('bae0bbf4-5492-413b-bc3b-67dd101785f5', 'legiscan-1318135', 0, 1, 30, 1),
  ('9fe02a8e-5963-4f0e-9c5e-fd8b68cd5aae', 'legiscan-1318136', 0, 1, 30, 1),
  ('56eb9c35-16b5-46d0-abdb-d1ce45e8ecc7', 'legiscan-1318731', 0, 1, 30, 1),
  ('dbcf008c-52c8-4976-b6db-7b9f07ff2dd4', 'legiscan-1318732', 0, 1, 30, 1),
  ('b7867b89-88dd-4e52-b269-9e3c44a2d59e', 'legiscan-1318946', 0, 1, 30, 1),
  ('7045af6f-8994-464a-8116-b838b61b0844', 'legiscan-1318947', 0, 1, 30, 1),
  ('9b0b5526-a22f-4e82-a002-f106e0eff56d', 'legiscan-1319419', 0, 1, 30, 1),
  ('977e1593-79d1-496a-bf14-e2df838aacb0', 'legiscan-1320181', 0, 1, 30, 1),
  ('d559f13b-269a-4178-94a3-184b9383e5f2', 'legiscan-1320182', 0, 1, 30, 1),
  ('81aa82dc-12e6-48a0-bb6c-820c11ef7efa', 'legiscan-1321320', 0, 1, 30, 1),
  ('c1158019-94c8-4944-9d8d-cb3d72308bb8', 'legiscan-1321321', 0, 1, 30, 1),
  ('ac110e93-332b-4d66-8b03-8bb240107325', 'legiscan-1321348', 0, 1, 30, 1),
  ('a36ded95-ac19-4d2e-8d9f-e4430fd7e15b', 'legiscan-1321349', 0, 1, 30, 1),
  ('a73a3af6-0f65-4e72-8d05-2a50d17530ae', 'legiscan-1321457', 0, 1, 30, 1),
  ('0e542c15-8881-4b24-bfd0-6c33b03f42a3', 'legiscan-1321458', 0, 1, 30, 1),
  ('324b90fe-51bf-4084-99af-b4db163ca424', 'legiscan-1322819', 0, 1, 29, 1),
  ('fc17a4c2-376e-48aa-96ef-b94af070735b', 'legiscan-1322819', 0, 1, 29, 1),
  ('b7714df6-71cd-4213-be3a-b054b91a2673', 'legiscan-1322820', 0, 1, 29, 1),
  ('1702e0b9-3178-4e19-bfd3-e412f99360e3', 'legiscan-1322820', 0, 1, 29, 1),
  ('c4b01200-2f85-4cdf-95fa-abaeb2194f96', 'legiscan-1322837', 0, 1, 29, 1),
  ('0c716d04-cc47-4a5f-a70d-66394d31defa', 'legiscan-1322837', 0, 1, 29, 1),
  ('ea361ccc-cc25-4841-9b2e-17b5d65035d5', 'legiscan-1322838', 0, 1, 29, 1),
  ('6b36a2a3-d701-42bd-a22a-7f87805e8deb', 'legiscan-1322838', 0, 1, 29, 1),
  ('c130d9ca-663c-4477-aa8f-6e7575ae2b91', 'legiscan-1322997', 0, 1, 29, 1),
  ('0c8e304b-cbee-4ee3-9cc3-9ed72fdc719a', 'legiscan-1322997', 0, 1, 29, 1),
  ('11066420-326c-4c18-817d-d0f276d726d0', 'legiscan-1322998', 0, 1, 29, 1),
  ('814f879b-3093-4464-91eb-07f81c90e3b0', 'legiscan-1322998', 0, 1, 29, 1),
  ('5a215029-f3cc-4001-afbb-25f8a8676851', 'legiscan-1323011', 0, 1, 29, 1),
  ('d9bd6213-9b3e-4d24-962d-a9d104e72557', 'legiscan-1323012', 0, 1, 29, 1),
  ('5d3e7364-a0e7-438e-a747-c305b617a3b1', 'legiscan-1323676', 0, 1, 29, 1),
  ('a194e063-bbca-4c64-b184-71edeeb2f88c', 'legiscan-1323676', 0, 1, 29, 1),
  ('ace1c95c-03b0-4866-bbe0-5528cfd071e4', 'legiscan-1323677', 0, 1, 29, 1),
  ('25d7e599-4d48-4a0a-b7f5-df79cd8a3d83', 'legiscan-1323677', 0, 1, 29, 1),
  ('0cc3037a-614a-4e70-8bb7-a39f255f3492', 'legiscan-1324531', 0, 1, 29, 1),
  ('41c28f58-476a-4ebc-af13-f547eebf6d87', 'legiscan-1324531', 0, 1, 29, 1),
  ('c5d39a79-e1a9-4dac-bfbe-adc820224223', 'legiscan-1324532', 0, 1, 29, 1),
  ('b76201d1-a9bf-4c2f-a7c4-5752c0921577', 'legiscan-1324532', 0, 1, 29, 1),
  ('87a4dd84-41fc-476d-b17f-f4a7d95d2d55', 'legiscan-1324535', 0, 1, 29, 1),
  ('72c10bc6-3931-4d62-9fdf-dcf106981b51', 'legiscan-1324535', 0, 1, 29, 1),
  ('b52c9141-8735-4a9b-ad6d-78f7bf09b639', 'legiscan-1324536', 0, 1, 29, 1),
  ('9bc74689-256b-4e82-b60a-495aa75583b4', 'legiscan-1324536', 0, 1, 29, 1),
  ('176dea1d-97da-468b-ae99-b9e7ef0246e6', 'legiscan-1324550', 0, 1, 29, 1),
  ('c4c3d13a-9962-44fe-b307-3c9d75614463', 'legiscan-1324550', 0, 1, 29, 1),
  ('2b64d69a-762f-4917-8535-537857d24e3d', 'legiscan-1324551', 0, 1, 29, 1),
  ('318173ec-3395-4d07-8fd8-75cd6da5b06c', 'legiscan-1324551', 0, 1, 29, 1),
  ('922ab828-5d9d-4eed-a523-2760f7dcc4fc', 'legiscan-1324623', 0, 1, 29, 1),
  ('c4bbdc3f-bac8-4c69-b8db-d2903a047075', 'legiscan-1324623', 0, 1, 29, 1),
  ('6f80bcda-3c1e-4300-9531-bd1b81b3d25f', 'legiscan-1324624', 0, 1, 29, 1),
  ('96f44abf-a6f5-4fe5-8d1d-bf2e5a4c8bc2', 'legiscan-1324624', 0, 1, 29, 1),
  ('9ee08377-db96-4336-b961-b17ff2cbb801', 'legiscan-1324735', 0, 1, 29, 1),
  ('e848b4b8-ddd4-47ea-9f9b-bfd9f3c1fbb1', 'legiscan-1325558', 0, 1, 30, 1),
  ('6b3c0215-fd55-4810-8842-c825806e61bf', 'legiscan-1325559', 0, 1, 30, 1),
  ('ae14d072-0858-4ceb-9cf6-d452cd1b561d', 'legiscan-1325614', 0, 1, 30, 1),
  ('c9534a53-dfd5-4089-aae6-e4f70b7f5243', 'legiscan-1325615', 0, 1, 30, 1),
  ('9238d72d-e4b8-4e04-833c-940dedbb30a6', 'legiscan-1325686', 0, 1, 30, 1),
  ('fea0c6f9-df24-4d2c-8df3-01208446e651', 'legiscan-1325687', 0, 1, 30, 1),
  ('f39e13d7-e0ba-442b-bd44-459d810b03db', 'legiscan-1325989', 0, 1, 30, 1),
  ('49443056-c59e-4973-b07a-e6410f56d3f8', 'legiscan-1325990', 0, 1, 30, 1),
  ('9a6b99c0-176d-45c8-bc15-04a02b8724f6', 'legiscan-1326251', 0, 1, 30, 1),
  ('d8ebff4b-2466-4bf6-8fa2-b3024fa7640f', 'legiscan-1326268', 0, 1, 30, 1),
  ('142fd3a5-93f0-46bd-8eb3-b3b37e531b28', 'legiscan-1326269', 0, 1, 30, 1),
  ('fd1296ed-e9e3-4172-91f2-4e23b6ca9473', 'legiscan-1326631', 0, 1, 30, 1),
  ('0a678b60-d747-4d71-8842-7f15f295a7fc', 'legiscan-1326853', 0, 1, 30, 1),
  ('b04ea65e-c22c-44cf-8972-ff87a0fe5234', 'legiscan-1327149', 0, 1, 30, 1),
  ('26d57572-689f-49b4-b00a-553b7d4984da', 'legiscan-1327684', 0, 1, 30, 1),
  ('4da012d3-1955-4304-b485-d05924f02c21', 'legiscan-1327685', 0, 1, 30, 1),
  ('87e1d343-2ed4-476e-bbef-96e7faee1d88', 'legiscan-1327696', 0, 1, 30, 1),
  ('bafc5c00-c898-48cc-b178-622178860a59', 'legiscan-1327697', 0, 1, 30, 1),
  ('c9b84a32-b3e8-4aa6-b372-57fce0375af3', 'legiscan-1327712', 0, 1, 30, 1),
  ('4e2735db-f38c-4a98-bf64-b71b9676423f', 'legiscan-1327713', 0, 1, 30, 1),
  ('be0ae686-8a24-4ad0-8434-3c80e4ca106a', 'legiscan-1328753', 0, 1, 30, 1),
  ('3f1123bf-de6e-4658-b134-183afebb4da2', 'legiscan-1328754', 0, 1, 30, 1),
  ('f40aa2ec-b649-4d49-b066-909499494010', 'legiscan-1328958', 0, 1, 30, 1),
  ('04f2819d-1f74-4f79-926b-a95499e8845a', 'legiscan-1329353', 0, 1, 30, 1),
  ('6f9e6ddb-02f8-427c-97de-bb46ae882e65', 'legiscan-1329354', 0, 1, 30, 1),
  ('aa9ab5b7-39ff-4fb9-9ade-5008422f924a', 'legiscan-1329392', 0, 1, 30, 1),
  ('cfd6ab95-4127-4915-a1f0-1e5a65c855b9', 'legiscan-1329393', 0, 1, 30, 1),
  ('492823bc-235c-4d24-a57b-d3db2fa74ac2', 'legiscan-1329458', 0, 1, 30, 1),
  ('d60abd68-aff4-4288-8a8a-920e9b4c549a', 'legiscan-1329459', 0, 1, 30, 1),
  ('23f73146-4b98-49e5-9ef5-c21ab32eeb26', 'legiscan-1329470', 0, 1, 30, 1),
  ('3d3c7166-4841-41d6-a815-e3b069e7d2a5', 'legiscan-1329471', 0, 1, 30, 1),
  ('cc40e3c5-17db-4e4c-8bca-6a936eebfc31', 'legiscan-1329477', 0, 1, 30, 1),
  ('d4689414-aec7-4d9b-88ea-6a79daa88bb6', 'legiscan-1329488', 0, 1, 30, 1),
  ('05343472-1964-4a93-8450-19e81d6873c1', 'legiscan-1329489', 0, 1, 30, 1),
  ('05bde4e6-fe78-4aea-a30d-52bd48f52d03', 'legiscan-1329497', 0, 1, 30, 1),
  ('f8b42b91-abdb-4659-b05f-971c45200ca9', 'legiscan-1329498', 0, 1, 30, 1),
  ('d153b2e3-ef42-4585-8d99-c08d72144389', 'legiscan-1329548', 0, 1, 30, 1),
  ('039a572c-103f-4fa0-9de7-00fa5305562a', 'legiscan-1329549', 0, 1, 30, 1),
  ('639eda66-511c-411f-9ca8-6e8712e5c23b', 'legiscan-1329552', 0, 1, 30, 1),
  ('fda698de-5726-4bc6-8185-a1f7e20ab31d', 'legiscan-1329553', 0, 1, 30, 1),
  ('bd9d335d-fbd1-42dd-8e21-08de26f8a91c', 'legiscan-1329688', 0, 1, 30, 1),
  ('73728450-1351-4d76-9fba-acc805523ae8', 'legiscan-1329689', 0, 1, 30, 1),
  ('296f32e8-b8d8-4e36-a817-a8bc1b318d0c', 'legiscan-1329720', 0, 1, 30, 1),
  ('4028c357-42bb-497f-8638-2e6a57e022af', 'legiscan-1329721', 0, 1, 30, 1),
  ('bc3e5533-9bac-41b7-a0be-7d787f44c7bd', 'legiscan-1329762', 0, 1, 30, 1),
  ('ae97da2c-7298-48d6-a85d-40c7195a537d', 'legiscan-1329792', 0, 1, 30, 1),
  ('b55fe8d1-2e30-420d-b769-8b503a9e67e3', 'legiscan-1329793', 0, 1, 30, 1),
  ('0bcd25a3-65e0-4d1f-9316-1861baa60a6c', 'legiscan-1329848', 0, 1, 30, 1),
  ('a6cb52ca-aeed-4162-bbf7-f601fa0629e2', 'legiscan-1329849', 0, 1, 30, 1),
  ('c98eca72-f874-444f-9f0d-31d8b8b75e7c', 'legiscan-1330371', 0, 1, 30, 1),
  ('314d1db2-ad97-4889-a5f2-3aa5dfcd6ce4', 'legiscan-1330372', 0, 1, 30, 1),
  ('a75d451b-932d-46b1-a09c-4e953549abd9', 'legiscan-1330934', 0, 1, 30, 1),
  ('f47dfc43-87e0-4583-801b-4bd548df260e', 'legiscan-1330935', 0, 1, 30, 1),
  ('4027d1a1-a0a8-45c2-8f5b-522645e91a69', 'legiscan-1332400', 0, 1, 30, 1),
  ('d97492d3-c5cd-486d-931b-e83ff264f5eb', 'legiscan-1332401', 0, 1, 30, 1),
  ('87809777-1c17-47aa-9d0e-8e91708e918f', 'legiscan-1332721', 0, 1, 30, 1),
  ('90fc3de1-c339-43b9-8671-e1c3c8d97881', 'legiscan-1332722', 0, 1, 30, 1),
  ('27afacfc-e937-4cd0-8877-ae0d2076a619', 'legiscan-1332744', 0, 1, 30, 1),
  ('3aec1e5d-54da-4a6a-b579-3161e4a1b8e5', 'legiscan-1332745', 0, 1, 30, 1),
  ('f81b1e64-7ec4-4334-974a-bf8b8fed4914', 'legiscan-1332888', 0, 1, 30, 1),
  ('a4a5f838-593d-4d4e-a952-ca7e6804abb1', 'legiscan-1332889', 0, 1, 30, 1),
  ('d0a153c4-06ff-45ca-aeb2-ab174628b6ff', 'legiscan-1334037', 0, 1, 30, 1),
  ('4dccac14-eef1-4f2c-b3ee-31d7c04913d8', 'legiscan-1334038', 0, 1, 30, 1),
  ('e9f29708-755a-4608-9a54-13ed1d69f1c9', 'legiscan-1334080', 0, 1, 30, 1),
  ('94ffc55d-b357-4197-8e13-668eda1c74e7', 'legiscan-1334081', 0, 1, 30, 1),
  ('13568cc2-3880-4758-b0ec-d0fda810c81a', 'legiscan-1334087', 0, 1, 30, 1),
  ('3f87d71b-ad46-4087-9532-1431e71693cf', 'legiscan-1334088', 0, 1, 30, 1),
  ('6f0cc4fc-68be-4603-9d05-c388908b7824', 'legiscan-1334109', 0, 1, 30, 1),
  ('203e704a-0795-44b1-92b2-c5fbb616edc5', 'legiscan-1334110', 0, 1, 30, 1),
  ('b8bc891b-a9e4-4efe-9443-999f1db66306', 'legiscan-1334111', 0, 1, 30, 1),
  ('f1c6a7b8-fb4c-4e39-9ad9-44bea8227532', 'legiscan-1334112', 0, 1, 30, 1),
  ('2a00641a-17e7-437a-90fe-3740e8d1904b', 'legiscan-1334115', 0, 1, 30, 1),
  ('30954f9e-1b5f-46c3-94c9-324df5767b58', 'legiscan-1334116', 0, 1, 30, 1),
  ('ade7046b-58c6-472b-adef-89f9df9c138c', 'legiscan-1334130', 0, 1, 30, 1),
  ('55c7ac9f-bbc3-496a-889e-284b07c0cfcd', 'legiscan-1334131', 0, 1, 30, 1),
  ('f50c14aa-0a20-40ec-a5ab-8d641430083e', 'legiscan-1334140', 0, 1, 30, 1),
  ('755527b2-ac10-4e60-8e7d-9bf9d00cf01d', 'legiscan-1334141', 0, 1, 30, 1),
  ('13d0466b-9cbf-45f0-a507-eadaa591bfdb', 'legiscan-1334213', 0, 1, 30, 1),
  ('3310960c-a26c-4360-ab6b-cce07d1c4c02', 'legiscan-1334214', 0, 1, 30, 1),
  ('6fe9edc1-0624-4200-b831-01935bfee4ff', 'legiscan-1334221', 0, 1, 30, 1),
  ('5ebb57e2-5337-48cd-b7de-f79fd55b0205', 'legiscan-1334222', 0, 1, 30, 1),
  ('aa81f507-1772-4eb4-80f3-5937969550c9', 'legiscan-1334529', 0, 1, 30, 1),
  ('ad6573c3-471e-4a57-a839-d393b43fd75c', 'legiscan-1334649', 0, 1, 30, 1),
  ('e0e6bad1-4021-431e-9e14-fe534694b251', 'legiscan-1334650', 0, 1, 30, 1),
  ('1b3f4c20-25dc-4a71-b00a-caeacfa4be5c', 'legiscan-1334660', 0, 1, 30, 1),
  ('349cc89b-9f14-43d5-bdf8-2d95fc7d1703', 'legiscan-1334684', 0, 1, 30, 1),
  ('2f469712-e7a6-44f1-9310-977a21c1de7a', 'legiscan-1334685', 0, 1, 30, 1),
  ('52b174e8-a31f-4f24-b449-28e61c8d0b7b', 'legiscan-1334854', 0, 1, 29, 1),
  ('7de1abd9-5db4-4c05-98cc-d609e51b94cf', 'legiscan-1334854', 0, 1, 29, 1),
  ('2dea31d4-06a0-45ea-a66a-15c42e428448', 'legiscan-1334855', 0, 1, 29, 1),
  ('b8a9e3d2-628c-42e2-b90d-724478391aa9', 'legiscan-1334855', 0, 1, 29, 1),
  ('511ccf8f-0a8a-4e86-bd01-32063bdafc7a', 'legiscan-1334941', 0, 1, 29, 1),
  ('5dbfe126-54ac-4a14-ab53-cf2c392ee861', 'legiscan-1334941', 0, 1, 29, 1),
  ('1ba4f2f2-1e2e-45fe-8c0a-d1f78b57c431', 'legiscan-1334942', 0, 1, 29, 1),
  ('2fde802a-6a61-4015-a979-e26bb33dc4d9', 'legiscan-1334942', 0, 1, 29, 1),
  ('5142b8df-0fc3-458f-b708-b9b5c3aafee5', 'legiscan-1336676', 0, 1, 30, 1),
  ('18664c21-1dec-456b-9ce9-4737b2bcc73c', 'legiscan-1340235', 0, 1, 30, 1),
  ('341e330c-4fed-4c87-b990-7954f060651d', 'legiscan-1340612', 0, 1, 30, 1),
  ('34a592d2-d8fe-4373-8ff7-567e49e06143', 'legiscan-1340803', 0, 1, 30, 1),
  ('41fef264-5276-422d-b080-3588aa5f3151', 'legiscan-1340940', 0, 1, 30, 1),
  ('42fbe2cf-9611-43b6-8a04-31de749d6605', 'legiscan-1343324', 0, 1, 30, 1),
  ('0359c256-cf3f-41d7-8f9b-bea84f81a98f', 'legiscan-1343374', 0, 1, 30, 1),
  ('6ee91f2f-893a-40f7-b484-3bd55e87bf8f', 'legiscan-1343566', 0, 1, 30, 1),
  ('47df1b71-f4e7-4bb8-9f6c-babe3e8faccc', 'legiscan-1345239', 0, 1, 30, 1),
  ('40eed0b6-51e8-418f-900b-6e8a350a7c13', 'legiscan-1345340', 0, 1, 30, 1),
  ('98011c1d-0908-46cc-9367-87e4af53ec8c', 'legiscan-1516381', 0, 1, 30, 1),
  ('5ed945d0-bf84-46f2-955c-752460033e87', 'legiscan-1516382', 0, 1, 30, 1),
  ('6d7ca52e-91aa-4b21-898e-a9271aeaccd1', 'legiscan-1522101', 0, 1, 30, 1),
  ('4a3493b9-2e1f-4ec4-848a-375cee845df1', 'legiscan-1528482', 0, 1, 30, 1),
  ('ad5949b3-0b82-4b69-b448-9dd5b1e917cf', 'legiscan-1531196', 0, 1, 30, 1),
  ('938c8ee7-7dbd-49c9-ab49-8b8dca7b9bd6', 'legiscan-1531197', 0, 1, 30, 1),
  ('5d925c03-4047-4189-8e6e-898a0d27440f', 'legiscan-1531341', 0, 1, 29, 1),
  ('0f658512-0e4b-4f27-bc0f-9bed6ac5f575', 'legiscan-1531341', 0, 1, 29, 1),
  ('42046788-15cf-4339-a28f-d032d13d9293', 'legiscan-1531342', 0, 1, 29, 1),
  ('2c309ebc-53af-4cfa-9901-f8b7c87ff9f8', 'legiscan-1531342', 0, 1, 29, 1),
  ('d9e51695-805c-48b2-8a43-0c5036d68e10', 'legiscan-1531522', 0, 1, 29, 1),
  ('f9e2ae47-8fa4-432e-bdd9-779c59c7eca8', 'legiscan-1531522', 0, 1, 29, 1),
  ('a366d19a-6888-47a3-9271-a7d476bdbdd2', 'legiscan-1531523', 0, 1, 29, 1),
  ('4465bbcc-a8cf-4f0e-938f-0837e6692298', 'legiscan-1531523', 0, 1, 29, 1),
  ('575c3b6f-00ef-4763-a284-4bdd53a1c703', 'legiscan-1533808', 0, 1, 30, 1),
  ('356312ea-4866-413f-9e13-dc02cc0bab38', 'legiscan-1533809', 0, 1, 30, 1),
  ('cc2a6a5c-3c26-4b02-8a34-da0a6c366c05', 'legiscan-1538741', 0, 1, 29, 1),
  ('28267dc0-2b3e-4931-9416-569a58bace32', 'legiscan-1538741', 0, 1, 29, 1),
  ('50dfa21a-802f-4fb5-beb6-5d70055ea553', 'legiscan-1538832', 0, 1, 29, 1),
  ('6c2e1f3f-6606-4d6d-8a0b-283b075f1af9', 'legiscan-1538832', 0, 1, 29, 1),
  ('ca6296d2-882d-435b-bde2-cd2b050c2490', 'legiscan-1538833', 0, 1, 29, 1),
  ('a0061181-f008-4c3c-b892-d528a500a1d5', 'legiscan-1538833', 0, 1, 29, 1),
  ('c8dbb09b-533c-473c-a852-77cd6ef7f3f5', 'legiscan-1539016', 0, 1, 29, 1),
  ('942ce14b-fcdb-4fc4-802b-de05ba07980d', 'legiscan-1539016', 0, 1, 29, 1),
  ('3c36be4a-9826-471e-b388-9f75415dbb9a', 'legiscan-1539017', 0, 1, 29, 1),
  ('d83893cc-94ce-46ab-b6d0-9694457139d7', 'legiscan-1539017', 0, 1, 29, 1),
  ('e8e4958e-3e3a-4cba-8e40-57877ac86c8d', 'legiscan-1539411', 0, 1, 29, 1),
  ('9158f7df-43c7-47bf-a786-42b3f79a3d3c', 'legiscan-1539411', 0, 1, 29, 1),
  ('56ae3c15-481e-4cd2-b9d0-880678cf73f6', 'legiscan-1542157', 0, 1, 29, 1),
  ('8682d93d-4b4e-4c75-a25a-370dd1310d18', 'legiscan-1542158', 0, 1, 29, 1),
  ('c42c5cc5-c841-401a-9e40-43bfb5909f15', 'legiscan-1542355', 0, 1, 29, 1),
  ('be4c2599-889c-4b01-9617-4fd9be09b034', 'legiscan-1542355', 0, 1, 29, 1),
  ('2649586e-5b27-4608-87bc-b4b846600962', 'legiscan-1542356', 0, 1, 29, 1),
  ('fb3e7d5d-29fb-4d4d-be8c-6d160771fff0', 'legiscan-1542356', 0, 1, 29, 1),
  ('ff008209-38b3-4fc5-a6a7-3afe9778c915', 'legiscan-1542374', 0, 1, 29, 1),
  ('0a5662f3-28d3-4740-90bf-ad1a92356e61', 'legiscan-1542374', 0, 1, 29, 1),
  ('de38ff92-a525-4a1f-82e6-63ccd7ffb1da', 'legiscan-1542375', 0, 1, 29, 1),
  ('7ccec2ba-e081-47e1-bc50-d95ac2edc263', 'legiscan-1542375', 0, 1, 29, 1),
  ('2ada6910-50d9-4b8b-a2fa-027beccce228', 'legiscan-1544855', 0, 1, 29, 1),
  ('635b95e1-8d42-4aea-af76-d9e1a7faf7b1', 'legiscan-1544855', 0, 1, 29, 1),
  ('5ac64939-6b10-4d42-ac6e-b5234093e2e4', 'legiscan-1544856', 0, 1, 29, 1),
  ('648bfb7b-fd7f-4382-b3d8-0afd45db47a2', 'legiscan-1544856', 0, 1, 29, 1),
  ('d6b9a8d5-0434-4595-8dfd-ec5b60f84526', 'legiscan-1548149', 0, 1, 30, 1),
  ('e31dc01f-266c-4a8c-a346-ef63c8011ec9', 'legiscan-1548150', 0, 1, 30, 1),
  ('c4881239-41ea-4ffd-b649-cc433968c3c3', 'legiscan-1548209', 0, 1, 29, 2),
  ('fb8900f9-d227-480f-b076-64a602d2edf2', 'legiscan-1548231', 0, 1, 30, 1),
  ('8af0c984-d3ba-4a95-98f5-396febef2d95', 'legiscan-1548232', 0, 1, 30, 1),
  ('bdd2ceaf-263f-45db-93c1-6ab23edfe5d4', 'legiscan-1548529', 0, 1, 30, 1),
  ('61e0777d-5d73-44a1-976b-c3c2e6698a3e', 'legiscan-1550513', 0, 1, 30, 1),
  ('4b1a6e93-4fa4-419b-bc8a-1786326ab4a9', 'legiscan-1550514', 0, 1, 30, 1),
  ('a20b0c24-0104-4031-88e6-5c8365ba745a', 'legiscan-1550594', 0, 1, 30, 1),
  ('44951f76-1cee-4299-9ea9-ca261109e3f4', 'legiscan-1550595', 0, 1, 30, 1),
  ('a9e9ee84-c3df-450b-b539-e5f595e41b34', 'legiscan-1550609', 0, 1, 30, 1),
  ('139bb69c-fbf1-4453-bf6c-aac39d84337b', 'legiscan-1550610', 0, 1, 30, 1),
  ('6f07c8a6-e76f-4746-b5e5-7a77dbb72240', 'legiscan-1554205', 0, 1, 30, 1),
  ('0ef4251e-cbf8-4356-9326-3e5c367143fc', 'legiscan-1554206', 0, 1, 30, 1),
  ('bd8c4695-0e30-4c7a-80f5-ab86008e64c4', 'legiscan-1554665', 0, 1, 30, 1),
  ('fb8309c5-4c43-4cd9-bc10-4fd0f0536658', 'legiscan-1554666', 0, 1, 30, 1),
  ('8c9f7857-e5db-4908-83de-8d7f50de754d', 'legiscan-1554682', 0, 1, 30, 1),
  ('0be36c80-2055-4ec9-873e-54a7dd1f87ff', 'legiscan-1554683', 0, 1, 30, 1),
  ('907d8b21-3db3-48b5-b745-b3dd57d16341', 'legiscan-1554943', 0, 1, 30, 1),
  ('8a12e490-efcb-42ba-91aa-19121267e03b', 'legiscan-1554944', 0, 1, 30, 1),
  ('ece49195-29e3-4c8f-9bd0-860567b6a621', 'legiscan-1555680', 0, 1, 30, 1),
  ('86c78aef-15d2-43ba-a3a4-cd24977b7244', 'legiscan-1555681', 0, 1, 30, 1),
  ('3803ea78-5933-4614-98b0-58ab374969fb', 'legiscan-1555823', 0, 1, 30, 1),
  ('19360f29-5adf-4c93-a9bc-c7cc7a85f988', 'legiscan-1555824', 0, 1, 30, 1),
  ('b75f35d4-4d19-4589-8c1f-2a800275136c', 'legiscan-1556013', 0, 1, 30, 1),
  ('ff43a38f-d7e7-4ec6-8400-c30f5e8ba5b9', 'legiscan-1556222', 0, 1, 30, 1),
  ('34038c77-ed45-41c9-a7e2-319a08c3707d', 'legiscan-1556223', 0, 1, 30, 1),
  ('9faeec33-8a37-4ac2-907e-acdd47791021', 'legiscan-1556262', 0, 1, 30, 1),
  ('c644bb4f-9baa-4c26-899c-308916c215cc', 'legiscan-1556263', 0, 1, 30, 1),
  ('9a26c05f-e37e-4746-811d-c4e63fd77a3e', 'legiscan-1556279', 0, 1, 30, 1),
  ('971ec205-2d79-445a-b839-db833f81a41f', 'legiscan-1556280', 0, 1, 30, 1),
  ('0f61d2d7-64ef-4f27-bd8b-44955cc42720', 'legiscan-1556932', 0, 1, 30, 1),
  ('e077d5c9-a917-4c2d-a4fe-2bdadd1802c5', 'legiscan-1557134', 0, 1, 30, 1),
  ('57e797ba-febe-47e4-a6ab-1e3fa8063290', 'legiscan-1557453', 0, 1, 30, 1),
  ('f7f487fe-80e8-4d65-8da4-688c9ea72fce', 'legiscan-1557454', 0, 1, 30, 1),
  ('5e963721-0f91-4dd6-933c-9118ea2fd1db', 'legiscan-1557830', 0, 1, 30, 1),
  ('e01efe6a-fdff-4879-ac08-926a3ef19896', 'legiscan-1557831', 0, 1, 30, 1),
  ('d9f7fa39-d77e-4c97-ae61-67573b99182c', 'legiscan-1559563', 0, 1, 30, 1),
  ('69ae69b3-7d64-4692-bb07-78248d94b472', 'legiscan-1559564', 0, 1, 30, 1),
  ('72399a4a-9427-4d46-9e11-184b4b6b17c0', 'legiscan-1561337', 0, 1, 30, 1),
  ('eff88d01-7a8c-46fc-9b8a-e2d3a61a6d55', 'legiscan-1561338', 0, 1, 30, 1),
  ('d4b05d09-f68e-40d8-ae3f-943111418ffb', 'legiscan-1561376', 0, 1, 30, 1),
  ('ba221a56-a792-4370-9f91-d968ac7c37bd', 'legiscan-1561377', 0, 1, 30, 1),
  ('e8552d0c-28a8-4378-b22e-7748bdd0fd43', 'legiscan-1561407', 0, 1, 30, 1),
  ('d593e933-dc39-4655-8b1c-b4693700e64f', 'legiscan-1561408', 0, 1, 30, 1),
  ('aa8103a4-3d44-4ade-a904-0dedf14d0f48', 'legiscan-1561441', 0, 1, 29, 1),
  ('bca53aef-85e7-4f60-a42c-ac9af85ccb21', 'legiscan-1561441', 0, 1, 29, 1),
  ('1945fd2b-d66c-4799-868b-9d203a9e5c1f', 'legiscan-1561442', 0, 1, 29, 1),
  ('0cf8d6a6-5952-41ad-a698-2baf1e35380d', 'legiscan-1561442', 0, 1, 29, 1),
  ('35ad119e-dd34-4ab2-86b0-60a7dd6a0833', 'legiscan-1561466', 0, 1, 30, 1),
  ('5fbb75ae-955d-440c-a3a9-20fc80695c2b', 'legiscan-1561467', 0, 1, 30, 1),
  ('fe424243-bf0a-4962-a6e8-56d103a829ce', 'legiscan-1563208', 0, 1, 30, 1),
  ('3029edc4-9d75-4953-b8be-6a9abd9b7f32', 'legiscan-1563209', 0, 1, 30, 1),
  ('bd359809-969f-4a67-ae69-c2046cc60e22', 'legiscan-1563210', 0, 1, 30, 1),
  ('c381561f-96f6-4852-ac67-c4dd81e593a7', 'legiscan-1563211', 0, 1, 30, 1),
  ('105fa112-49fb-46f3-b284-6b2eb8bdb163', 'legiscan-1563278', 0, 1, 30, 1),
  ('37a870b7-f72c-4fd0-8975-2d18bff22b1f', 'legiscan-1563279', 0, 1, 30, 1),
  ('4595bb53-0a17-45bd-8b1a-1adbe243a419', 'legiscan-1563291', 0, 1, 30, 1),
  ('c3bca12a-f538-43c7-8e4a-a7551c12970e', 'legiscan-1563292', 0, 1, 30, 1),
  ('83e114bf-ad6d-4242-9c95-176a3ae9a138', 'legiscan-1564081', 0, 1, 30, 1),
  ('7147ac1e-c47b-4652-a213-2195e1ba5751', 'legiscan-1564082', 0, 1, 30, 1),
  ('14d49a66-f615-4139-884c-f267c1a28769', 'legiscan-1565539', 0, 1, 30, 1),
  ('fd980b26-32cb-4920-902f-e82efb49d916', 'legiscan-1565638', 0, 1, 30, 1),
  ('23659693-20a2-4e9d-a762-0cbf5a290163', 'legiscan-1565639', 0, 1, 30, 1),
  ('ff602454-7819-484c-a613-8f31f4d8f6ed', 'legiscan-1566070', 0, 1, 30, 1),
  ('16635051-fcbe-4093-ad90-fc4e7d469772', 'legiscan-1566071', 0, 1, 30, 1),
  ('24ceee6a-6775-4fbe-aef4-f07ed5468de0', 'legiscan-1566168', 0, 1, 30, 1),
  ('747ded35-f48f-4013-9947-e93046a84931', 'legiscan-1566169', 0, 1, 30, 1),
  ('a934fd27-c2d7-4d17-9469-44ff474ebf93', 'legiscan-1566363', 0, 1, 30, 1),
  ('03414b74-8872-412f-8791-65eedb8e1323', 'legiscan-1566364', 0, 1, 30, 1),
  ('06ad64c5-51c6-46bd-8508-b444addeaa65', 'legiscan-1566764', 0, 1, 30, 1),
  ('a633e361-6477-42ff-871e-90044d99f662', 'legiscan-1566765', 0, 1, 30, 1),
  ('adb439ea-9edd-430e-9775-0f6037e94193', 'legiscan-1568105', 0, 1, 30, 1),
  ('4714ba66-ad6a-4e78-9104-7eea5c52e7f3', 'legiscan-1568106', 0, 1, 30, 1),
  ('c84afab6-0dfc-4d5d-8282-ba2cc2e2596f', 'legiscan-1568113', 0, 1, 30, 1),
  ('128216e1-253f-4b07-a72f-1f278ddc66e6', 'legiscan-1568114', 0, 1, 30, 1),
  ('d8972ea1-3d5a-462a-b7d9-111f3a2ace74', 'legiscan-1568311', 0, 1, 30, 1),
  ('4f69d1fb-25a7-4dfe-8356-95f928ae8eab', 'legiscan-1568312', 0, 1, 30, 1),
  ('f245a172-b0d0-43da-920d-9e9f018d323a', 'legiscan-1568722', 0, 1, 30, 1),
  ('31509cc9-a830-450b-86f2-3d7d1bd37cbf', 'legiscan-1568723', 0, 1, 30, 1),
  ('65157c66-547b-406d-bc1c-d540583f43b1', 'legiscan-1568819', 0, 1, 30, 1),
  ('5865a967-4eb4-448c-9c07-73a4ac2b3e65', 'legiscan-1568820', 0, 1, 30, 1),
  ('64af49fd-229b-4dd5-96f4-b2048a54cc50', 'legiscan-1568983', 0, 1, 30, 1),
  ('cd04989a-1b52-4628-9d67-55a82480320a', 'legiscan-1568984', 0, 1, 30, 1),
  ('0c106232-bc7b-4ac1-a120-eddfa17bda8c', 'legiscan-1568999', 0, 1, 30, 1),
  ('615409b9-deda-49f5-b66a-986bff9c11a4', 'legiscan-1569000', 0, 1, 30, 1),
  ('39cc9747-39c9-4e88-8410-d7e2ae0a65f1', 'legiscan-1569016', 0, 1, 30, 1),
  ('054aa380-fe81-4f86-a13f-61f5a62809aa', 'legiscan-1569030', 0, 1, 30, 1),
  ('bf787407-f120-4c31-9f6e-8f00af0363de', 'legiscan-1569031', 0, 1, 30, 1),
  ('204a80bf-52ce-49bd-ac45-8752458ad86b', 'legiscan-1570231', 0, 1, 29, 1),
  ('1fb96cfd-d760-4c13-866e-0d7296aacfe7', 'legiscan-1570231', 0, 1, 29, 1),
  ('3831d9a0-f61f-4c89-af73-3b23771ebf31', 'legiscan-1570232', 0, 1, 29, 1),
  ('fd626aba-da51-4795-bf0e-2b313c347166', 'legiscan-1570232', 0, 1, 29, 1),
  ('fcb77d90-593b-4e57-927c-6ea6cdc1d548', 'legiscan-1570289', 0, 1, 29, 1),
  ('c09b446c-1308-4981-8973-59d333338434', 'legiscan-1570289', 0, 1, 29, 1),
  ('435ff418-a2b5-441a-8be8-8703c754abb9', 'legiscan-1570290', 0, 1, 29, 1),
  ('ee3eb311-14c4-44e3-91ce-5c7a02f6139c', 'legiscan-1570290', 0, 1, 29, 1),
  ('75fb5f4a-ffff-4bf9-b71d-63b3b76933e3', 'legiscan-1570298', 0, 1, 29, 1),
  ('91dd1485-d194-49ef-ab82-25fa548743e9', 'legiscan-1570298', 0, 1, 29, 1),
  ('a43eccb0-25d3-4af2-a9f4-f1435d164da3', 'legiscan-1570299', 0, 1, 29, 1),
  ('4dcf39b5-ba68-42ee-af86-512ad2dc7148', 'legiscan-1570299', 0, 1, 29, 1),
  ('4f11c5f5-9803-4370-b0f2-b181f13092bf', 'legiscan-1570366', 0, 1, 29, 1),
  ('1a79311e-be3a-4a17-8db9-553ec418e371', 'legiscan-1570366', 0, 1, 29, 1),
  ('a91b80c1-5c9e-4775-aafe-5d79f01e83ec', 'legiscan-1570367', 0, 1, 29, 1),
  ('61915662-c41d-45f3-88c9-f56df3aab4cf', 'legiscan-1570367', 0, 1, 29, 1),
  ('6bf91dbb-bc0f-4144-bbfd-e9dacd9c1df1', 'legiscan-1570393', 0, 1, 29, 1),
  ('c876d315-0078-4cc5-bf07-a480bd30383d', 'legiscan-1570393', 0, 1, 29, 1),
  ('3d6a9ab9-3622-4bc3-8753-278c13bd8f8e', 'legiscan-1570394', 0, 1, 29, 1),
  ('1d76aa73-014c-4813-8511-9886e1ccdd61', 'legiscan-1570394', 0, 1, 29, 1),
  ('4ec57195-ece2-4679-af49-8f594ec03eb4', 'legiscan-1570404', 0, 1, 29, 1),
  ('36fe5586-37d3-42f1-83ec-870a135e8bdb', 'legiscan-1570404', 0, 1, 29, 1),
  ('4cd68c08-e4d0-4c2c-a16b-0fcf07f57902', 'legiscan-1570405', 0, 1, 29, 1),
  ('763dadb7-9e78-423e-a2a6-ae5a2a9efe3e', 'legiscan-1570405', 0, 1, 29, 1),
  ('9d0615ef-b7cb-4a40-8204-64a48e4c18ad', 'legiscan-1570468', 0, 1, 30, 1),
  ('0b86d6f2-5d26-439c-a601-3d0064d3579e', 'legiscan-1570469', 0, 1, 30, 1),
  ('cbc5547d-7e91-4f18-9032-a18211f935ea', 'legiscan-1570478', 0, 1, 30, 1),
  ('21700dc6-a551-4e66-ad52-e0430c1d3099', 'legiscan-1570479', 0, 1, 30, 1),
  ('7ca8f187-5d85-424b-825d-9a3f233d2092', 'legiscan-1570523', 0, 1, 29, 1),
  ('52bc7e35-a26d-4348-8030-624a3ba3f2e4', 'legiscan-1570523', 0, 1, 29, 1),
  ('2d9c2971-e017-4606-89a4-977f26678866', 'legiscan-1570836', 0, 1, 29, 1),
  ('27d41ebb-f36e-44e0-88a8-970a0cf208ab', 'legiscan-1570836', 0, 1, 29, 1),
  ('1eb50e80-f760-4df4-b43e-e1fee66e4307', 'legiscan-1570837', 0, 1, 29, 1),
  ('d42500b5-89e6-4fd8-a76f-4115b5742513', 'legiscan-1570837', 0, 1, 29, 1),
  ('b92398f0-6a99-432f-b51b-7b384470b621', 'legiscan-1570863', 0, 1, 30, 1),
  ('4411e309-c306-46f2-964a-acdb02f05157', 'legiscan-1570864', 0, 1, 30, 1),
  ('52f8aebe-2836-46f9-996a-1680089b9611', 'legiscan-1570905', 0, 1, 30, 1),
  ('08578197-2ba4-4553-8918-456646e78166', 'legiscan-1570906', 0, 1, 30, 1),
  ('e2d68def-73b8-4f25-8d33-dc79b230e3f6', 'legiscan-1571692', 0, 1, 30, 1),
  ('4979984d-d79f-4fb6-88e3-10a6919703e8', 'legiscan-1571693', 0, 1, 30, 1),
  ('568ccec2-ca86-4cf7-a03f-b21bd0782b4c', 'legiscan-1572323', 0, 1, 30, 1),
  ('37763760-272f-4f43-b69d-db64f7d247ec', 'legiscan-1572324', 0, 1, 30, 1),
  ('a77d306a-1ecd-4ce3-ae88-1c77d6f8dc9b', 'legiscan-1572448', 0, 1, 30, 1),
  ('5bbb28f6-90ba-4604-8d74-aefe4bc70927', 'legiscan-1572449', 0, 1, 30, 1),
  ('712e90bd-b122-43e2-b316-fa7c102f17ad', 'legiscan-1573361', 0, 1, 30, 1),
  ('676950af-b268-48e8-9cec-bd5f32b09147', 'legiscan-1573362', 0, 1, 30, 1),
  ('08be83f9-b76d-4d59-b846-1b9836c818ae', 'legiscan-1573431', 0, 1, 30, 1),
  ('95fe0e1f-a02d-48e6-a2d4-3f1cbfa88edd', 'legiscan-1573467', 0, 1, 30, 1),
  ('17bddf7a-3c46-414c-86d2-44a622ef948e', 'legiscan-1573468', 0, 1, 30, 1),
  ('c599e32d-7eba-4d5b-a622-109732aff739', 'legiscan-1573472', 0, 1, 30, 1),
  ('e8fabfde-91e4-40fa-992b-3977a53fd932', 'legiscan-1573473', 0, 1, 30, 1),
  ('09c33196-43b9-4b07-adcc-33b41964860b', 'legiscan-1573586', 0, 1, 30, 1),
  ('1a227f3f-bf4f-4655-86df-fa9f9370adeb', 'legiscan-1573587', 0, 1, 30, 1),
  ('190e19f0-6243-498a-a892-b0488b8e311d', 'legiscan-1573667', 0, 1, 30, 1),
  ('af4bc4c8-c519-43b5-9540-77debd5cc6ad', 'legiscan-1573668', 0, 1, 30, 1),
  ('64b6ed2e-d4f2-4c32-b12f-3499073f23d6', 'legiscan-1573695', 0, 1, 30, 1),
  ('a9dad7ba-c0a4-4098-ad9f-e9500986fab2', 'legiscan-1573696', 0, 1, 30, 1),
  ('a1de0c6d-53b9-4349-ae7a-c726568442d6', 'legiscan-1573719', 0, 1, 30, 1),
  ('9c1a6361-f374-4dd4-8de9-c4672de63b69', 'legiscan-1573720', 0, 1, 30, 1),
  ('2cd72e5c-b5ba-4f02-aab2-cc3148fff4fb', 'legiscan-1573723', 0, 1, 30, 1),
  ('66f0f405-efcb-4ed5-979e-257899511edd', 'legiscan-1573724', 0, 1, 30, 1),
  ('3bb46a0a-dae0-44ec-8c1d-f593d551572f', 'legiscan-1573734', 0, 1, 30, 1),
  ('0fc4cde1-8018-4b86-8157-6d2f1137ac60', 'legiscan-1573735', 0, 1, 30, 1),
  ('16585a79-990a-4044-b358-11355c1bf84c', 'legiscan-1574539', 0, 1, 30, 1),
  ('c87c8a87-f8fb-48fb-940c-32d836ac9335', 'legiscan-1574540', 0, 1, 30, 1),
  ('7d99c136-da49-4df0-bf29-24c7b77bb0bb', 'legiscan-1574625', 0, 1, 30, 1),
  ('9598ec72-e61b-40dc-b08b-9d4d75f9c96b', 'legiscan-1574626', 0, 1, 30, 1),
  ('2476ba01-f8f2-452e-b407-b73c8bff3241', 'legiscan-1574720', 0, 1, 30, 1),
  ('300481cd-6253-4f19-8ea6-fae3647cefe0', 'legiscan-1574721', 0, 1, 30, 1),
  ('076a5e2e-3593-4b16-ae67-dffa33012aee', 'legiscan-1574726', 0, 1, 30, 1),
  ('2eb638ef-2594-4ad1-a743-aa0a4b5491f9', 'legiscan-1574773', 0, 1, 30, 1),
  ('5a4ddc48-1dd1-4182-a6e5-b889cd2b8bb1', 'legiscan-1575031', 0, 1, 30, 1),
  ('fe0e6cfb-e8d5-45d1-88a8-3db2c63eda58', 'legiscan-1575434', 0, 1, 30, 1),
  ('6320915d-d625-4806-9c64-e1130533f0fc', 'legiscan-1575435', 0, 1, 30, 1),
  ('38a98b88-0bc7-45a8-91e3-09920436bcc5', 'legiscan-1575546', 0, 1, 30, 1),
  ('bd63f4a8-7dba-4a6a-91ef-9ba1f3070d1a', 'legiscan-1575658', 0, 1, 30, 1),
  ('3edab404-c4fa-49eb-9aa1-f01a381e96fb', 'legiscan-1575666', 0, 1, 30, 1),
  ('befd539d-e9a7-45f7-90c1-52daff9e2d24', 'legiscan-1575704', 0, 1, 30, 1),
  ('7a1cc179-764f-42fa-b5c2-adacec8cb8e0', 'legiscan-1575705', 0, 1, 30, 1),
  ('a95c5d03-0c01-4e82-bfbb-571980b29a14', 'legiscan-1576978', 0, 1, 30, 1),
  ('cb646ba1-0665-4c62-b33b-84c4a0564d49', 'legiscan-1576979', 0, 1, 30, 1),
  ('9977b1a3-ec5a-477a-825d-bd7aa75bc6c5', 'legiscan-1577987', 0, 1, 30, 1),
  ('ec064e6e-ee4b-47c6-a4b5-eed250581d07', 'legiscan-1577988', 0, 1, 30, 1),
  ('cbbad944-0f66-441c-a25f-20a6a17457a2', 'legiscan-1578169', 0, 1, 30, 1),
  ('420d1ced-a5a4-4313-a38d-37ccc21d848c', 'legiscan-1578170', 0, 1, 30, 1),
  ('81fc0aa6-26f2-472f-bc86-195809babea8', 'legiscan-1578179', 0, 1, 30, 1),
  ('6223cf56-e1ca-4d88-abfa-32d37d9424b6', 'legiscan-1578180', 0, 1, 30, 1),
  ('d1e9adfb-ae2e-483d-be46-647327df7883', 'legiscan-1578193', 0, 1, 30, 1),
  ('3fbb06ee-7e9a-4257-93c1-4d0fd7b3cbe4', 'legiscan-1578194', 0, 1, 30, 1),
  ('4578ec77-5b6a-401d-9bc2-ef5a3d16ad55', 'legiscan-1578201', 0, 1, 30, 1),
  ('2fa09ee4-6b8f-4ebb-859c-19ef32d8f59b', 'legiscan-1578202', 0, 1, 30, 1),
  ('aa05db5c-c70a-4f33-ae6f-c17f916c6e88', 'legiscan-1578205', 0, 1, 30, 1),
  ('545d26b7-3355-465c-948c-239769c877f7', 'legiscan-1578215', 0, 1, 30, 1),
  ('24fdff51-9682-45d3-b2e9-5bafca48d373', 'legiscan-1578216', 0, 1, 30, 1),
  ('6638d6f1-7a94-4da8-9936-a527387c1aa1', 'legiscan-1578229', 0, 1, 30, 1),
  ('1fb2f75c-f3d7-4984-9a57-df0f7c1a8821', 'legiscan-1578230', 0, 1, 30, 1),
  ('4bb093f4-5a61-4769-9504-baebf6f61f2f', 'legiscan-1578421', 0, 1, 30, 1),
  ('d197f6c0-3009-4b99-985b-c0655fb1499b', 'legiscan-1578422', 0, 1, 30, 1),
  ('f900ad3e-681f-4fa1-ac45-8fd2d0228d89', 'legiscan-1578457', 0, 1, 30, 1),
  ('d211582c-11ad-44ec-9b62-f5ec73bb61e2', 'legiscan-1578458', 0, 1, 30, 1),
  ('a5360d36-85c0-4b6d-b343-a5294ea1391f', 'legiscan-1578483', 0, 1, 30, 1),
  ('ca2e7ea0-582d-4ec8-8fb4-dcbfa8e0cb08', 'legiscan-1578484', 0, 1, 30, 1),
  ('5b120a0e-c5e2-4ffa-8f2e-9ce17fe8f91b', 'legiscan-1578493', 0, 1, 30, 1),
  ('d46a3b88-0df0-413b-bb2d-171b2763eef5', 'legiscan-1578494', 0, 1, 30, 1),
  ('a03f3a7e-62c1-4772-9426-a8603f3e4cc1', 'legiscan-1578496', 0, 1, 30, 1),
  ('af8dfd0e-28d7-4efe-aafa-0538a85d675f', 'legiscan-1578497', 0, 1, 30, 1),
  ('3fe36d91-96cc-49d4-9e5c-17e452cfaaa4', 'legiscan-1578506', 0, 1, 30, 1),
  ('eb138daf-5cd6-4987-828d-8cddeea33ab6', 'legiscan-1578507', 0, 1, 30, 1),
  ('d0f32d08-f6c3-4a77-aa38-9bed2da8fbfb', 'legiscan-1578522', 0, 1, 30, 1),
  ('ed2f5e50-f207-4056-9c18-cceb3ff4e45e', 'legiscan-1578523', 0, 1, 30, 1),
  ('a00408c8-d0c5-42b2-9b08-ca00abe22872', 'legiscan-1578574', 0, 1, 30, 1),
  ('9314f634-b3c7-4a0c-bdd2-52dea1afd32d', 'legiscan-1578575', 0, 1, 30, 1),
  ('cdec693d-4555-4646-8bd5-b72984219de8', 'legiscan-1578598', 0, 1, 30, 1),
  ('b03731e0-6d5c-4eb7-ba35-ca5e9dce92c3', 'legiscan-1578599', 0, 1, 30, 1),
  ('62aaf357-a101-4b06-8a57-2448dc714e37', 'legiscan-1578600', 0, 1, 30, 1),
  ('7c9148ee-a4fc-45c0-a52b-8162329dd29d', 'legiscan-1578601', 0, 1, 30, 1),
  ('8f28f058-5511-4e1e-85a2-2bc5322162dc', 'legiscan-1578677', 0, 1, 30, 1),
  ('6c32fd9f-c50b-44dc-8926-80e028cb7dda', 'legiscan-1578678', 0, 1, 30, 1),
  ('9f36b4a6-ec9b-4b41-83d0-ab74a104fd6e', 'legiscan-1578685', 0, 1, 30, 1),
  ('83516e31-701d-409b-9fe6-2a69a6c64cbf', 'legiscan-1578686', 0, 1, 30, 1),
  ('529784ab-e7c8-4085-9597-3b2fe0fc80c3', 'legiscan-1578708', 0, 1, 30, 1),
  ('7426d439-a188-4878-aa11-41b4d4d5244d', 'legiscan-1579555', 0, 1, 30, 1),
  ('5daeb9a5-90d5-4fdf-a615-3ace62e9a013', 'legiscan-1579556', 0, 1, 30, 1),
  ('7c6d4afc-6f91-4dee-a739-3027c880d602', 'legiscan-1579596', 0, 1, 30, 1),
  ('a326cdff-1660-46f7-85fa-1ed4dcd8871d', 'legiscan-1579597', 0, 1, 30, 1),
  ('72acc417-8d14-4ef3-8c5d-72e508a6774f', 'legiscan-1579618', 0, 1, 30, 1),
  ('6674aa09-b229-400e-a6b9-768f7668dac9', 'legiscan-1579643', 0, 1, 30, 1),
  ('c81b7ac4-e221-4c79-a3cc-5aa7022af944', 'legiscan-1579644', 0, 1, 30, 1),
  ('4d71776f-f5f8-47c3-a5d5-4f0a40fcf09b', 'legiscan-1579646', 0, 1, 30, 1),
  ('4f7813ba-5afd-4867-8ce3-d65a7976f549', 'legiscan-1579675', 0, 1, 30, 1),
  ('951a2146-f055-4f68-89d7-93b1d5ab87cc', 'legiscan-1579676', 0, 1, 30, 1),
  ('3f69489b-1115-4372-9430-ca50a535e3cb', 'legiscan-1579689', 0, 1, 30, 1),
  ('dcc34359-8f94-47f9-a626-c81c846ccede', 'legiscan-1579690', 0, 1, 30, 1),
  ('6bb7d8dd-8079-4530-a4a2-d9e3e06586b6', 'legiscan-1579703', 0, 1, 30, 1),
  ('dfdeeb2b-80d1-430b-b962-ee4bed708b05', 'legiscan-1579704', 0, 1, 30, 1),
  ('7c2d7954-53d5-4546-8e6d-83a13def436a', 'legiscan-1579735', 0, 1, 30, 1),
  ('73f4a999-2315-49fb-9e39-0b2f84d1749c', 'legiscan-1579736', 0, 1, 30, 1),
  ('874e5fcc-f336-41a6-82f3-581ada4be6c1', 'legiscan-1579931', 0, 1, 30, 1),
  ('a53e81d3-5041-451d-8f09-29d23dae5e37', 'legiscan-1579932', 0, 1, 30, 1),
  ('727470af-4e4f-49b2-b8ba-47d8af1bc8a6', 'legiscan-1581014', 0, 1, 30, 1),
  ('de0a2731-37c9-4a34-8077-5dabc6dd0f1d', 'legiscan-1581015', 0, 1, 30, 1),
  ('dfe44945-a6b1-4207-bf15-f8b7366952ab', 'legiscan-1581049', 0, 1, 30, 1),
  ('abf5fbe5-b5fd-4989-94f9-9047cee1c9a1', 'legiscan-1581050', 0, 1, 30, 1),
  ('dcc83f0f-b872-4784-a0fd-13fdf8cf069d', 'legiscan-1581065', 0, 1, 30, 1),
  ('0eecfc95-5b77-4b7d-8629-9edfa64b3c7b', 'legiscan-1581066', 0, 1, 30, 1),
  ('ec3d73e9-bb0a-475b-96cc-1a7d8b54594b', 'legiscan-1581180', 0, 1, 30, 1),
  ('3c50b143-ba9a-4fe7-8129-5149129dc3f8', 'legiscan-1581217', 0, 1, 30, 1),
  ('a9ddd8c4-7ee5-4114-b0ca-f8fe5716ee6d', 'legiscan-1581218', 0, 1, 30, 1),
  ('377d9360-8f05-4ff2-8a62-aba0925e2b66', 'legiscan-1581237', 0, 1, 30, 1),
  ('75bec232-02ef-4b89-b50e-2e54dbf13bdd', 'legiscan-1581238', 0, 1, 30, 1),
  ('072ff412-1a5e-4eea-b6fb-30af600dcf54', 'legiscan-1581278', 0, 1, 30, 1),
  ('298cbeee-ac75-4535-b38a-5d200ffe2743', 'legiscan-1581279', 0, 1, 30, 1),
  ('af464357-a774-4ed0-974c-9bd34f254588', 'legiscan-1581317', 0, 1, 30, 1),
  ('f25a4fa8-6aaf-4b03-9d8e-4304927177cf', 'legiscan-1581318', 0, 1, 30, 1),
  ('7634a38f-4542-41e7-bb5c-aaab44ca89d3', 'legiscan-1581323', 0, 1, 30, 1),
  ('0b5c80ba-2c2f-4d66-ad1b-b06ae17ae7bf', 'legiscan-1581324', 0, 1, 30, 1),
  ('ff173648-e693-4128-88dd-29448332ee95', 'legiscan-1581433', 0, 1, 30, 1),
  ('7e0440d4-0622-4721-9e3c-11c5df6ee0fc', 'legiscan-1581434', 0, 1, 30, 1),
  ('df523372-6ffa-43bc-a5a9-01b5fc2a807f', 'legiscan-1581459', 0, 1, 30, 1),
  ('e5484bf8-9f8d-4a50-83e8-a242b71e5832', 'legiscan-1581460', 0, 1, 30, 1),
  ('07f98c75-5dd1-4ab7-975f-62fe52b10ce2', 'legiscan-1581470', 0, 1, 30, 1),
  ('bdff36c0-2f03-43ee-904a-8bf2fb8ed13d', 'legiscan-1581471', 0, 1, 30, 1),
  ('6b82f51b-93c3-45ce-9262-3074a836b592', 'legiscan-1581822', 0, 1, 30, 1),
  ('94d18866-98a3-4597-8249-f8389afa2108', 'legiscan-1581823', 0, 1, 30, 1),
  ('e4a30759-3e0e-421b-9f99-9a25b48c4916', 'legiscan-1582372', 0, 1, 30, 1),
  ('8963e135-a67c-49f8-9c96-70f7df8acdd9', 'legiscan-1582386', 0, 1, 30, 1),
  ('f9f4f55b-a4ea-4cd6-9d9d-c66bfa89ad23', 'legiscan-1582387', 0, 1, 30, 1),
  ('b003f154-ce70-4677-9612-d973ad48482f', 'legiscan-1582434', 0, 1, 30, 1),
  ('31b05e72-6ee0-4fcf-a917-b642f6c771b8', 'legiscan-1582534', 0, 1, 30, 1),
  ('4eaab493-a5c2-4a5e-a186-22f87ea60890', 'legiscan-1582542', 0, 1, 30, 1),
  ('8e7e1dbd-02c9-4318-a054-2b4744f50401', 'legiscan-1582545', 0, 1, 30, 1),
  ('c539931e-e1a9-4948-b0a1-2da42bc2eb23', 'legiscan-1582572', 0, 1, 30, 1),
  ('6bd5049b-863a-4559-a8de-edb8f39a74d7', 'legiscan-1582679', 0, 1, 30, 1),
  ('803645b4-d908-4eaa-84bb-6a8246b0a18c', 'legiscan-1582680', 0, 1, 30, 1),
  ('7e98c322-1853-4166-b1a7-786734a3d432', 'legiscan-1582925', 0, 1, 30, 1),
  ('282669ed-ac0a-4709-9bc5-6ac397e9ca7d', 'legiscan-1582926', 0, 1, 30, 1),
  ('91121937-a6b9-4d3b-b595-edb4654cfc22', 'legiscan-1582973', 0, 1, 30, 1),
  ('0a67b502-4485-4028-8b52-f6d74284868b', 'legiscan-1583934', 0, 1, 30, 1),
  ('760270a6-4179-4385-a4d5-15ffbf28d539', 'legiscan-1583937', 0, 1, 30, 1),
  ('a9307901-efc2-4118-8b84-a89b3acbf40f', 'legiscan-1583994', 0, 1, 30, 1),
  ('0f8d5c6a-48c7-4e80-99ed-6830aa6522c9', 'legiscan-1584154', 0, 1, 30, 1),
  ('202e7ffe-2490-40af-9109-89ede52a754d', 'legiscan-1584172', 0, 1, 30, 1),
  ('5fc43bf3-3c3c-4d36-8153-25c52f16ffa0', 'legiscan-1585465', 0, 1, 30, 1),
  ('e13b8747-4a1a-462e-891b-aea97936092a', 'legiscan-1585493', 0, 1, 30, 1),
  ('08919af9-c181-4afd-b42e-63ae8d3443f9', 'legiscan-1587254', 0, 1, 30, 1),
  ('776402ad-9026-4f80-abad-67fb1625f584', 'legiscan-1587394', 0, 1, 30, 1),
  ('fb049a01-2349-4726-9919-79b54338c6a2', 'legiscan-1588578', 0, 1, 30, 1),
  ('be258901-53f4-4981-bc5c-4bf155491622', 'legiscan-1592105', 0, 1, 30, 1),
  ('a09a0420-872f-4fb6-8eed-2b9fe986754d', 'legiscan-1594302', 0, 1, 30, 1),
  ('bbc4d9f3-3a76-42ab-a637-b935229f7ff5', 'legiscan-1594714', 0, 1, 30, 1),
  ('50deb0a6-f85a-4b64-9925-07e2f84caa42', 'legiscan-1596995', 0, 1, 30, 1),
  ('4288c028-48cc-4627-b5ae-2ace56dccd76', 'legiscan-1596996', 0, 1, 30, 1),
  ('bb215fd0-b841-4efd-a75d-2051f9654095', 'legiscan-1598936', 0, 1, 30, 1),
  ('4db21e78-4562-4306-8bf8-9adb52c2051d', 'legiscan-1598937', 0, 1, 30, 1),
  ('7372dc18-e0d4-452b-8b47-499993cfc2c4', 'legiscan-1598989', 0, 1, 30, 1),
  ('ee39fd70-4edd-4dfc-bbf9-6755ccaf77e8', 'legiscan-1598990', 0, 1, 30, 1),
  ('eaf22c75-2a93-47e4-8979-5d4a5bd9c7c6', 'legiscan-1599002', 0, 1, 30, 1),
  ('37a28679-14b0-4cf2-b561-f944064781ab', 'legiscan-1599003', 0, 1, 30, 1),
  ('1fb14e0b-f7c7-41cf-a843-407e52487332', 'legiscan-1599006', 0, 1, 30, 1),
  ('ecd0356b-7046-4f9c-978b-aae4f271a8ac', 'legiscan-1599007', 0, 1, 30, 1),
  ('388fc851-c911-40ea-ab28-30318c5288cb', 'legiscan-1599012', 0, 1, 30, 1),
  ('3322e0cc-ea22-4135-b937-5f4173b5a2c3', 'legiscan-1599013', 0, 1, 30, 1),
  ('b2ef5e7e-9f82-4022-9285-539aa008cea4', 'legiscan-1599019', 0, 1, 30, 1);

-- The stored rows of every id above, read once by primary key.
CREATE TEMP TABLE ca_0731_now ON COMMIT DROP AS
  SELECT v.id, v.external_vote_id, v.politician_id, v.position, v.source, v.yea_count, v.nay_count, v.roll_call_id, v.confirmed_from
    FROM essentials.legislative_votes v
   WHERE v.id = ANY('{00a11ff1-eb0f-432e-bb09-ae42e327ba6f,01555c0c-77c2-437f-a9db-c8924f0d261d,03414b74-8872-412f-8791-65eedb8e1323,0359c256-cf3f-41d7-8f9b-bea84f81a98f,039a572c-103f-4fa0-9de7-00fa5305562a,04f2819d-1f74-4f79-926b-a95499e8845a,05343472-1964-4a93-8450-19e81d6873c1,054aa380-fe81-4f86-a13f-61f5a62809aa,05bde4e6-fe78-4aea-a30d-52bd48f52d03,06ad64c5-51c6-46bd-8508-b444addeaa65,072ff412-1a5e-4eea-b6fb-30af600dcf54,076a5e2e-3593-4b16-ae67-dffa33012aee,07f98c75-5dd1-4ab7-975f-62fe52b10ce2,08578197-2ba4-4553-8918-456646e78166,086d0100-6135-41cb-9400-730f4e07e30f,08919af9-c181-4afd-b42e-63ae8d3443f9,08be83f9-b76d-4d59-b846-1b9836c818ae,09c33196-43b9-4b07-adcc-33b41964860b,0a5662f3-28d3-4740-90bf-ad1a92356e61,0a678b60-d747-4d71-8842-7f15f295a7fc,0a67b502-4485-4028-8b52-f6d74284868b,0b5c80ba-2c2f-4d66-ad1b-b06ae17ae7bf,0b86d6f2-5d26-439c-a601-3d0064d3579e,0bcd25a3-65e0-4d1f-9316-1861baa60a6c,0be36c80-2055-4ec9-873e-54a7dd1f87ff,0c106232-bc7b-4ac1-a120-eddfa17bda8c,0c716d04-cc47-4a5f-a70d-66394d31defa,0c8e304b-cbee-4ee3-9cc3-9ed72fdc719a,0cc3037a-614a-4e70-8bb7-a39f255f3492,0cf8d6a6-5952-41ad-a698-2baf1e35380d,0d76b7f2-7471-40c1-a46a-26d76aa2edde,0e542c15-8881-4b24-bfd0-6c33b03f42a3,0ed9c79e-283c-4a22-b495-c82f1da1162d,0eecfc95-5b77-4b7d-8629-9edfa64b3c7b,0ef4251e-cbf8-4356-9326-3e5c367143fc,0f61d2d7-64ef-4f27-bd8b-44955cc42720,0f658512-0e4b-4f27-bc0f-9bed6ac5f575,0f8d5c6a-48c7-4e80-99ed-6830aa6522c9,0fc4cde1-8018-4b86-8157-6d2f1137ac60,105fa112-49fb-46f3-b284-6b2eb8bdb163,11066420-326c-4c18-817d-d0f276d726d0,128216e1-253f-4b07-a72f-1f278ddc66e6,13568cc2-3880-4758-b0ec-d0fda810c81a,139bb69c-fbf1-4453-bf6c-aac39d84337b,13d0466b-9cbf-45f0-a507-eadaa591bfdb,142fd3a5-93f0-46bd-8eb3-b3b37e531b28,14d49a66-f615-4139-884c-f267c1a28769,1560ad4f-42c9-4b92-837a-db12e38a2961,16585a79-990a-4044-b358-11355c1bf84c,16635051-fcbe-4093-ad90-fc4e7d469772,1702e0b9-3178-4e19-bfd3-e412f99360e3,17262379-9582-466d-b598-0e2b9fe0f5bd,176dea1d-97da-468b-ae99-b9e7ef0246e6,17bddf7a-3c46-414c-86d2-44a622ef948e,184a833b-d50a-4aee-8f62-8617f525037c,18664c21-1dec-456b-9ce9-4737b2bcc73c,190e19f0-6243-498a-a892-b0488b8e311d,19360f29-5adf-4c93-a9bc-c7cc7a85f988,1945fd2b-d66c-4799-868b-9d203a9e5c1f,1a227f3f-bf4f-4655-86df-fa9f9370adeb,1a79311e-be3a-4a17-8db9-553ec418e371,1ab5a76a-3fed-4feb-a20e-b3b704461164,1b3f4c20-25dc-4a71-b00a-caeacfa4be5c,1ba4f2f2-1e2e-45fe-8c0a-d1f78b57c431,1bdf25cf-9395-4bde-913a-f2ff50c37b8c,1d76aa73-014c-4813-8511-9886e1ccdd61,1eb50e80-f760-4df4-b43e-e1fee66e4307,1fb14e0b-f7c7-41cf-a843-407e52487332,1fb2f75c-f3d7-4984-9a57-df0f7c1a8821,1fb96cfd-d760-4c13-866e-0d7296aacfe7,202e7ffe-2490-40af-9109-89ede52a754d,203e704a-0795-44b1-92b2-c5fbb616edc5,204a80bf-52ce-49bd-ac45-8752458ad86b,21700dc6-a551-4e66-ad52-e0430c1d3099,23659693-20a2-4e9d-a762-0cbf5a290163,23f73146-4b98-49e5-9ef5-c21ab32eeb26,2476ba01-f8f2-452e-b407-b73c8bff3241,24cd06cc-c626-49a4-baff-eaa41279db97,24ceee6a-6775-4fbe-aef4-f07ed5468de0,24fdff51-9682-45d3-b2e9-5bafca48d373,25d7e599-4d48-4a0a-b7f5-df79cd8a3d83,2649586e-5b27-4608-87bc-b4b846600962,26d57572-689f-49b4-b00a-553b7d4984da,27afacfc-e937-4cd0-8877-ae0d2076a619,27d41ebb-f36e-44e0-88a8-970a0cf208ab,28055439-e537-4d09-b0c1-b2fd158e4bdd,282669ed-ac0a-4709-9bc5-6ac397e9ca7d,28267dc0-2b3e-4931-9416-569a58bace32,28ca4aea-7a36-433c-9832-0868fdff384c,296f32e8-b8d8-4e36-a817-a8bc1b318d0c,298cbeee-ac75-4535-b38a-5d200ffe2743,2a00641a-17e7-437a-90fe-3740e8d1904b,2a3159a9-4ea5-406b-aeae-93594f05c2db,2ada6910-50d9-4b8b-a2fa-027beccce228,2b64d69a-762f-4917-8535-537857d24e3d,2c309ebc-53af-4cfa-9901-f8b7c87ff9f8,2cd72e5c-b5ba-4f02-aab2-cc3148fff4fb,2d9c2971-e017-4606-89a4-977f26678866,2dea31d4-06a0-45ea-a66a-15c42e428448,2eb638ef-2594-4ad1-a743-aa0a4b5491f9,2f469712-e7a6-44f1-9310-977a21c1de7a,2f4f321b-1f48-421a-a686-9e6f05eeb63b,2fa09ee4-6b8f-4ebb-859c-19ef32d8f59b,2fde802a-6a61-4015-a979-e26bb33dc4d9,300481cd-6253-4f19-8ea6-fae3647cefe0,3029edc4-9d75-4953-b8be-6a9abd9b7f32,30954f9e-1b5f-46c3-94c9-324df5767b58,30bdbd1f-4ad9-4b86-9cc4-6ee7dbb3f6e1,314d1db2-ad97-4889-a5f2-3aa5dfcd6ce4,31509cc9-a830-450b-86f2-3d7d1bd37cbf,318173ec-3395-4d07-8fd8-75cd6da5b06c,31b05e72-6ee0-4fcf-a917-b642f6c771b8,324b90fe-51bf-4084-99af-b4db163ca424,3310960c-a26c-4360-ab6b-cce07d1c4c02,3322e0cc-ea22-4135-b937-5f4173b5a2c3,3332e5e4-4c18-4715-af05-d9384b0399f9,33da3107-9836-41af-89fa-0ead7458fc66,34038c77-ed45-41c9-a7e2-319a08c3707d,341e330c-4fed-4c87-b990-7954f060651d,34684ab0-713b-454d-b98a-46902a5024b4,349cc89b-9f14-43d5-bdf8-2d95fc7d1703,34a592d2-d8fe-4373-8ff7-567e49e06143,34e47912-3938-4f9b-af4e-ba8fc1e1f04c,356312ea-4866-413f-9e13-dc02cc0bab38,35ad119e-dd34-4ab2-86b0-60a7dd6a0833,36fe5586-37d3-42f1-83ec-870a135e8bdb,3708ccb8-7ea7-4ae7-beae-2736bdb8026d,37763760-272f-4f43-b69d-db64f7d247ec,377d9360-8f05-4ff2-8a62-aba0925e2b66,37a28679-14b0-4cf2-b561-f944064781ab,37a870b7-f72c-4fd0-8975-2d18bff22b1f,3803ea78-5933-4614-98b0-58ab374969fb,3831d9a0-f61f-4c89-af73-3b23771ebf31,388fc851-c911-40ea-ab28-30318c5288cb,38a98b88-0bc7-45a8-91e3-09920436bcc5,39cc9747-39c9-4e88-8410-d7e2ae0a65f1,3aec1e5d-54da-4a6a-b579-3161e4a1b8e5,3bb46a0a-dae0-44ec-8c1d-f593d551572f,3c36be4a-9826-471e-b388-9f75415dbb9a,3c50b143-ba9a-4fe7-8129-5149129dc3f8,3d3c7166-4841-41d6-a815-e3b069e7d2a5,3d6a9ab9-3622-4bc3-8753-278c13bd8f8e,3edab404-c4fa-49eb-9aa1-f01a381e96fb,3f1123bf-de6e-4658-b134-183afebb4da2,3f69489b-1115-4372-9430-ca50a535e3cb,3f87d71b-ad46-4087-9532-1431e71693cf,3fbb06ee-7e9a-4257-93c1-4d0fd7b3cbe4,3fe36d91-96cc-49d4-9e5c-17e452cfaaa4,4027d1a1-a0a8-45c2-8f5b-522645e91a69,4028c357-42bb-497f-8638-2e6a57e022af,40eed0b6-51e8-418f-900b-6e8a350a7c13,41c28f58-476a-4ebc-af13-f547eebf6d87,41fef264-5276-422d-b080-3588aa5f3151,42046788-15cf-4339-a28f-d032d13d9293,420d1ced-a5a4-4313-a38d-37ccc21d848c,4251f6bc-115b-4f7d-b0ab-a012e886e045,4288c028-48cc-4627-b5ae-2ace56dccd76,42fbe2cf-9611-43b6-8a04-31de749d6605,434d0f01-96b3-465e-89da-e77f20f410cb,435ff418-a2b5-441a-8be8-8703c754abb9,4411e309-c306-46f2-964a-acdb02f05157,4465bbcc-a8cf-4f0e-938f-0837e6692298,44951f76-1cee-4299-9ea9-ca261109e3f4,4578ec77-5b6a-401d-9bc2-ef5a3d16ad55,4595bb53-0a17-45bd-8b1a-1adbe243a419,4714ba66-ad6a-4e78-9104-7eea5c52e7f3,47df1b71-f4e7-4bb8-9f6c-babe3e8faccc,492823bc-235c-4d24-a57b-d3db2fa74ac2,49443056-c59e-4973-b07a-e6410f56d3f8,4979984d-d79f-4fb6-88e3-10a6919703e8,4a3493b9-2e1f-4ec4-848a-375cee845df1,4ab44c5c-e638-40db-bc9a-c981f481ab15,4b1a6e93-4fa4-419b-bc8a-1786326ab4a9,4bb093f4-5a61-4769-9504-baebf6f61f2f,4cd68c08-e4d0-4c2c-a16b-0fcf07f57902,4d71776f-f5f8-47c3-a5d5-4f0a40fcf09b,4da012d3-1955-4304-b485-d05924f02c21,4db21e78-4562-4306-8bf8-9adb52c2051d,4dccac14-eef1-4f2c-b3ee-31d7c04913d8,4dcf39b5-ba68-42ee-af86-512ad2dc7148,4dd45650-0536-4cbf-8736-afeebca90235,4e2735db-f38c-4a98-bf64-b71b9676423f,4e865002-f852-4f6f-93b9-6627e7673975,4eaab493-a5c2-4a5e-a186-22f87ea60890,4ec57195-ece2-4679-af49-8f594ec03eb4,4f11c5f5-9803-4370-b0f2-b181f13092bf,4f69d1fb-25a7-4dfe-8356-95f928ae8eab,4f7813ba-5afd-4867-8ce3-d65a7976f549,4ff65062-112a-426c-8d57-83577c88cabb,50deb0a6-f85a-4b64-9925-07e2f84caa42,50dfa21a-802f-4fb5-beb6-5d70055ea553,511ccf8f-0a8a-4e86-bd01-32063bdafc7a,5142b8df-0fc3-458f-b708-b9b5c3aafee5,517946b3-9ec7-4468-9d48-eb0c24601fc3,529784ab-e7c8-4085-9597-3b2fe0fc80c3,52b174e8-a31f-4f24-b449-28e61c8d0b7b,52bc7e35-a26d-4348-8030-624a3ba3f2e4,52f8aebe-2836-46f9-996a-1680089b9611,545d26b7-3355-465c-948c-239769c877f7,55c7ac9f-bbc3-496a-889e-284b07c0cfcd,568ccec2-ca86-4cf7-a03f-b21bd0782b4c,56ae3c15-481e-4cd2-b9d0-880678cf73f6,56eb9c35-16b5-46d0-abdb-d1ce45e8ecc7,575c3b6f-00ef-4763-a284-4bdd53a1c703,57e797ba-febe-47e4-a6ab-1e3fa8063290,5865a967-4eb4-448c-9c07-73a4ac2b3e65,59f6c76f-e730-4cbe-82fb-924148620b3d,5a00b851-d9d6-4b46-a34f-bf2f1ae52824,5a215029-f3cc-4001-afbb-25f8a8676851,5a4ddc48-1dd1-4182-a6e5-b889cd2b8bb1,5ac64939-6b10-4d42-ac6e-b5234093e2e4,5b120a0e-c5e2-4ffa-8f2e-9ce17fe8f91b,5bbb28f6-90ba-4604-8d74-aefe4bc70927,5d3e7364-a0e7-438e-a747-c305b617a3b1,5d925c03-4047-4189-8e6e-898a0d27440f,5da855a3-9fa1-4ece-bcbc-b1bf025abbac,5daeb9a5-90d5-4fdf-a615-3ace62e9a013,5dbfe126-54ac-4a14-ab53-cf2c392ee861,5e2b65a8-2a1c-485f-ac78-ae32b5bc0405,5e774607-ae82-408e-ab97-0875e411199a,5e963721-0f91-4dd6-933c-9118ea2fd1db,5ebb57e2-5337-48cd-b7de-f79fd55b0205,5ed945d0-bf84-46f2-955c-752460033e87,5f6f4150-badb-4b77-9ba3-cbc0ca60b370,5fbb75ae-955d-440c-a3a9-20fc80695c2b,5fc43bf3-3c3c-4d36-8153-25c52f16ffa0,615409b9-deda-49f5-b66a-986bff9c11a4,61915662-c41d-45f3-88c9-f56df3aab4cf,61e0777d-5d73-44a1-976b-c3c2e6698a3e,6223cf56-e1ca-4d88-abfa-32d37d9424b6,62aaf357-a101-4b06-8a57-2448dc714e37,62ad5084-2446-406f-95d0-9178a73d6112,6320915d-d625-4806-9c64-e1130533f0fc,635b95e1-8d42-4aea-af76-d9e1a7faf7b1,636ef06d-1bb6-4d74-af5b-d76ec53f5816,639eda66-511c-411f-9ca8-6e8712e5c23b,648bfb7b-fd7f-4382-b3d8-0afd45db47a2,64af49fd-229b-4dd5-96f4-b2048a54cc50,64b6ed2e-d4f2-4c32-b12f-3499073f23d6,65157c66-547b-406d-bc1c-d540583f43b1,6638d6f1-7a94-4da8-9936-a527387c1aa1,6674aa09-b229-400e-a6b9-768f7668dac9,66f0f405-efcb-4ed5-979e-257899511edd,676950af-b268-48e8-9cec-bd5f32b09147,69084154-3ebb-4c98-918b-880a3e89c161,69ae69b3-7d64-4692-bb07-78248d94b472,6b36a2a3-d701-42bd-a22a-7f87805e8deb,6b3c0215-fd55-4810-8842-c825806e61bf,6b82f51b-93c3-45ce-9262-3074a836b592,6bb7d8dd-8079-4530-a4a2-d9e3e06586b6,6bd5049b-863a-4559-a8de-edb8f39a74d7,6bf1b462-255d-4b65-a837-cc9d8362c428,6bf91dbb-bc0f-4144-bbfd-e9dacd9c1df1,6c2e1f3f-6606-4d6d-8a0b-283b075f1af9,6c32fd9f-c50b-44dc-8926-80e028cb7dda,6d7ca52e-91aa-4b21-898e-a9271aeaccd1,6ee91f2f-893a-40f7-b484-3bd55e87bf8f,6f07c8a6-e76f-4746-b5e5-7a77dbb72240,6f0cc4fc-68be-4603-9d05-c388908b7824,6f80bcda-3c1e-4300-9531-bd1b81b3d25f,6f9e6ddb-02f8-427c-97de-bb46ae882e65,6fe9edc1-0624-4200-b831-01935bfee4ff,7045af6f-8994-464a-8116-b838b61b0844,712e90bd-b122-43e2-b316-fa7c102f17ad,7147ac1e-c47b-4652-a213-2195e1ba5751,72399a4a-9427-4d46-9e11-184b4b6b17c0,7251ec11-e414-422e-a8dc-6a21a98041ae,727470af-4e4f-49b2-b8ba-47d8af1bc8a6,72acc417-8d14-4ef3-8c5d-72e508a6774f,72c10bc6-3931-4d62-9fdf-dcf106981b51,73728450-1351-4d76-9fba-acc805523ae8,7372dc18-e0d4-452b-8b47-499993cfc2c4,73f4a999-2315-49fb-9e39-0b2f84d1749c,7426d439-a188-4878-aa11-41b4d4d5244d,746a8061-f8d5-4bb3-93ef-83d9e1c496a6,747ded35-f48f-4013-9947-e93046a84931,755527b2-ac10-4e60-8e7d-9bf9d00cf01d,75bec232-02ef-4b89-b50e-2e54dbf13bdd,75fb5f4a-ffff-4bf9-b71d-63b3b76933e3,760270a6-4179-4385-a4d5-15ffbf28d539,7634a38f-4542-41e7-bb5c-aaab44ca89d3,763dadb7-9e78-423e-a2a6-ae5a2a9efe3e,776402ad-9026-4f80-abad-67fb1625f584,7a1cc179-764f-42fa-b5c2-adacec8cb8e0,7b4e0c0a-10df-43d2-bf3e-4d6e8bdc3feb,7b8be4cc-ff42-4fb6-b7c2-d6233f7c5d9c,7c2d7954-53d5-4546-8e6d-83a13def436a,7c6d4afc-6f91-4dee-a739-3027c880d602,7c9148ee-a4fc-45c0-a52b-8162329dd29d,7ca8f187-5d85-424b-825d-9a3f233d2092,7ccec2ba-e081-47e1-bc50-d95ac2edc263,7d99c136-da49-4df0-bf29-24c7b77bb0bb,7de1abd9-5db4-4c05-98cc-d609e51b94cf,7e0440d4-0622-4721-9e3c-11c5df6ee0fc,7e98c322-1853-4166-b1a7-786734a3d432,7fc861cc-2b97-4aed-8f22-d53d9edc2e32,7ff119bc-2998-4809-b2e5-bf531466b9df,803645b4-d908-4eaa-84bb-6a8246b0a18c,814f879b-3093-4464-91eb-07f81c90e3b0,81aa82dc-12e6-48a0-bb6c-820c11ef7efa,81e63681-4deb-49a5-b178-6d850f41fa41,81fc0aa6-26f2-472f-bc86-195809babea8,83516e31-701d-409b-9fe6-2a69a6c64cbf,83e114bf-ad6d-4242-9c95-176a3ae9a138,8682d93d-4b4e-4c75-a25a-370dd1310d18,86c78aef-15d2-43ba-a3a4-cd24977b7244,86cbe0c7-d531-4733-b955-a74cb89a52ee,874e5fcc-f336-41a6-82f3-581ada4be6c1,87809777-1c17-47aa-9d0e-8e91708e918f,87a4dd84-41fc-476d-b17f-f4a7d95d2d55,87e1d343-2ed4-476e-bbef-96e7faee1d88,8963e135-a67c-49f8-9c96-70f7df8acdd9,8a12e490-efcb-42ba-91aa-19121267e03b,8af0c984-d3ba-4a95-98f5-396febef2d95,8c9f7857-e5db-4908-83de-8d7f50de754d,8dade6f7-260e-4707-868d-da0bf1d6ef5e,8e7e1dbd-02c9-4318-a054-2b4744f50401,8e84f432-96a2-4f1c-b31f-616cfa47f301,8f28f058-5511-4e1e-85a2-2bc5322162dc,907d8b21-3db3-48b5-b745-b3dd57d16341,90fc3de1-c339-43b9-8671-e1c3c8d97881,91121937-a6b9-4d3b-b595-edb4654cfc22,9158f7df-43c7-47bf-a786-42b3f79a3d3c,91dd1485-d194-49ef-ab82-25fa548743e9,922ab828-5d9d-4eed-a523-2760f7dcc4fc,9238d72d-e4b8-4e04-833c-940dedbb30a6,9314f634-b3c7-4a0c-bdd2-52dea1afd32d,938c8ee7-7dbd-49c9-ab49-8b8dca7b9bd6,942ce14b-fcdb-4fc4-802b-de05ba07980d,94d18866-98a3-4597-8249-f8389afa2108,94ffc55d-b357-4197-8e13-668eda1c74e7,951a2146-f055-4f68-89d7-93b1d5ab87cc,957f0cad-d358-42ed-b505-58165ec4e00a,9598ec72-e61b-40dc-b08b-9d4d75f9c96b,95dafd2d-ae83-415a-9c53-6a9036393588,95fe0e1f-a02d-48e6-a2d4-3f1cbfa88edd,96f44abf-a6f5-4fe5-8d1d-bf2e5a4c8bc2,971ec205-2d79-445a-b839-db833f81a41f,977e1593-79d1-496a-bf14-e2df838aacb0,98011c1d-0908-46cc-9367-87e4af53ec8c,982062c9-9d2a-4bbb-b505-752a740fd64c,9977b1a3-ec5a-477a-825d-bd7aa75bc6c5,9a26c05f-e37e-4746-811d-c4e63fd77a3e,9a6b99c0-176d-45c8-bc15-04a02b8724f6,9b0b5526-a22f-4e82-a002-f106e0eff56d,9bc74689-256b-4e82-b60a-495aa75583b4,9c1a6361-f374-4dd4-8de9-c4672de63b69,9d0615ef-b7cb-4a40-8204-64a48e4c18ad,9ee05e0e-53f1-456b-b7bd-c579a58b48e0,9ee08377-db96-4336-b961-b17ff2cbb801,9f36b4a6-ec9b-4b41-83d0-ab74a104fd6e,9faeec33-8a37-4ac2-907e-acdd47791021,9fe02a8e-5963-4f0e-9c5e-fd8b68cd5aae,a00408c8-d0c5-42b2-9b08-ca00abe22872,a0061181-f008-4c3c-b892-d528a500a1d5,a03f3a7e-62c1-4772-9426-a8603f3e4cc1,a09a0420-872f-4fb6-8eed-2b9fe986754d,a194e063-bbca-4c64-b184-71edeeb2f88c,a1de0c6d-53b9-4349-ae7a-c726568442d6,a20b0c24-0104-4031-88e6-5c8365ba745a,a2bb7b49-e015-4316-8256-04de5c3808b6,a326cdff-1660-46f7-85fa-1ed4dcd8871d,a366d19a-6888-47a3-9271-a7d476bdbdd2,a36b645a-ade9-4d04-8205-fd5e15f3bc0f,a36ded95-ac19-4d2e-8d9f-e4430fd7e15b,a43eccb0-25d3-4af2-a9f4-f1435d164da3,a4820497-8ad4-4fb3-a2f7-b302b358cacc,a4a5f838-593d-4d4e-a952-ca7e6804abb1,a5360d36-85c0-4b6d-b343-a5294ea1391f,a53e81d3-5041-451d-8f09-29d23dae5e37,a633e361-6477-42ff-871e-90044d99f662,a6cb52ca-aeed-4162-bbf7-f601fa0629e2,a73a3af6-0f65-4e72-8d05-2a50d17530ae,a75d451b-932d-46b1-a09c-4e953549abd9,a77d306a-1ecd-4ce3-ae88-1c77d6f8dc9b,a84f95cc-e786-479c-bd52-b197da31f4df,a91b80c1-5c9e-4775-aafe-5d79f01e83ec,a9307901-efc2-4118-8b84-a89b3acbf40f,a934fd27-c2d7-4d17-9469-44ff474ebf93,a95c5d03-0c01-4e82-bfbb-571980b29a14,a9dad7ba-c0a4-4098-ad9f-e9500986fab2,a9ddd8c4-7ee5-4114-b0ca-f8fe5716ee6d,a9e9ee84-c3df-450b-b539-e5f595e41b34,aa05db5c-c70a-4f33-ae6f-c17f916c6e88,aa8103a4-3d44-4ade-a904-0dedf14d0f48,aa81f507-1772-4eb4-80f3-5937969550c9,aa9ab5b7-39ff-4fb9-9ade-5008422f924a,abf5fbe5-b5fd-4989-94f9-9047cee1c9a1,ac110e93-332b-4d66-8b03-8bb240107325,ac2bf158-5e65-45ea-be09-89feefa82101,ace1c95c-03b0-4866-bbe0-5528cfd071e4,ad5949b3-0b82-4b69-b448-9dd5b1e917cf,ad6573c3-471e-4a57-a839-d393b43fd75c,adb439ea-9edd-430e-9775-0f6037e94193,adbe0605-fb89-4b8e-84b1-69dcfdc50585,ade7046b-58c6-472b-adef-89f9df9c138c,ae14d072-0858-4ceb-9cf6-d452cd1b561d,ae97da2c-7298-48d6-a85d-40c7195a537d,af464357-a774-4ed0-974c-9bd34f254588,af4bc4c8-c519-43b5-9540-77debd5cc6ad,af8dfd0e-28d7-4efe-aafa-0538a85d675f,b003f154-ce70-4677-9612-d973ad48482f,b03731e0-6d5c-4eb7-ba35-ca5e9dce92c3,b04ea65e-c22c-44cf-8972-ff87a0fe5234,b2ef5e7e-9f82-4022-9285-539aa008cea4,b2fb8204-8ca4-4929-a516-6cecfaf3c72a,b3a9483f-4f79-41a9-8619-ec3fd906a8e2,b3bf68d8-fbf7-468f-8ca2-84f75c24ef4d,b44f5032-a2a4-4316-97f9-8c5ebfee8f23,b4a0eccb-433d-4bb8-96f3-ad86cdbc0bec,b51137c5-b762-42c0-9757-3cabc87a9dfb,b52c9141-8735-4a9b-ad6d-78f7bf09b639,b55fe8d1-2e30-420d-b769-8b503a9e67e3,b587e07b-687f-44de-b879-1c76e4272530,b75f35d4-4d19-4589-8c1f-2a800275136c,b76201d1-a9bf-4c2f-a7c4-5752c0921577,b7714df6-71cd-4213-be3a-b054b91a2673,b7867b89-88dd-4e52-b269-9e3c44a2d59e,b843840f-ce6c-4919-9d42-1dcca65409b5,b8a9e3d2-628c-42e2-b90d-724478391aa9,b8bc891b-a9e4-4efe-9443-999f1db66306,b92398f0-6a99-432f-b51b-7b384470b621,ba221a56-a792-4370-9f91-d968ac7c37bd,bae0bbf4-5492-413b-bc3b-67dd101785f5,bafc5c00-c898-48cc-b178-622178860a59,bb215fd0-b841-4efd-a75d-2051f9654095,bbc4d9f3-3a76-42ab-a637-b935229f7ff5,bc3e5533-9bac-41b7-a0be-7d787f44c7bd,bca53aef-85e7-4f60-a42c-ac9af85ccb21,bd359809-969f-4a67-ae69-c2046cc60e22,bd63f4a8-7dba-4a6a-91ef-9ba1f3070d1a,bd8c4695-0e30-4c7a-80f5-ab86008e64c4,bd9d335d-fbd1-42dd-8e21-08de26f8a91c,bdd2ceaf-263f-45db-93c1-6ab23edfe5d4,bdff36c0-2f03-43ee-904a-8bf2fb8ed13d,be0ae686-8a24-4ad0-8434-3c80e4ca106a,be258901-53f4-4981-bc5c-4bf155491622,be4c2599-889c-4b01-9617-4fd9be09b034,befd539d-e9a7-45f7-90c1-52daff9e2d24,bf787407-f120-4c31-9f6e-8f00af0363de,c09b446c-1308-4981-8973-59d333338434,c10780d8-98ef-46b5-be76-1dc5481f5ae6,c1158019-94c8-4944-9d8d-cb3d72308bb8,c130d9ca-663c-4477-aa8f-6e7575ae2b91,c2dcbace-fdce-4105-b9be-cc01f48c44b8,c381561f-96f6-4852-ac67-c4dd81e593a7,c3bca12a-f538-43c7-8e4a-a7551c12970e,c42c5cc5-c841-401a-9e40-43bfb5909f15,c4881239-41ea-4ffd-b649-cc433968c3c3,c4b01200-2f85-4cdf-95fa-abaeb2194f96,c4bbdc3f-bac8-4c69-b8db-d2903a047075,c4c3d13a-9962-44fe-b307-3c9d75614463,c539931e-e1a9-4948-b0a1-2da42bc2eb23,c542a4cf-0291-4265-acca-634d1ac1396a,c599e32d-7eba-4d5b-a622-109732aff739,c5d39a79-e1a9-4dac-bfbe-adc820224223,c644bb4f-9baa-4c26-899c-308916c215cc,c753ffc6-44dc-4d26-afe0-e0d18d8298bb,c81b7ac4-e221-4c79-a3cc-5aa7022af944,c84afab6-0dfc-4d5d-8282-ba2cc2e2596f,c876d315-0078-4cc5-bf07-a480bd30383d,c87c8a87-f8fb-48fb-940c-32d836ac9335,c8dbb09b-533c-473c-a852-77cd6ef7f3f5,c9534a53-dfd5-4089-aae6-e4f70b7f5243,c97aab99-9cb4-494f-abbc-73c2c826a76d,c98eca72-f874-444f-9f0d-31d8b8b75e7c,c9b84a32-b3e8-4aa6-b372-57fce0375af3,ca2e7ea0-582d-4ec8-8fb4-dcbfa8e0cb08,ca6296d2-882d-435b-bde2-cd2b050c2490,cb646ba1-0665-4c62-b33b-84c4a0564d49,cba6d2d8-cdea-4eea-b6ac-d6b2accc8c8a,cbbad944-0f66-441c-a25f-20a6a17457a2,cbc5547d-7e91-4f18-9032-a18211f935ea,cc2a6a5c-3c26-4b02-8a34-da0a6c366c05,cc2f7e17-63aa-4f2f-a658-20a86e627c79,cc40e3c5-17db-4e4c-8bca-6a936eebfc31,ccd543ba-79c0-4c2b-994b-3a298c3e4b27,cd04989a-1b52-4628-9d67-55a82480320a,cde75d4b-5bda-4c86-8270-b77203e0f17c,cdec693d-4555-4646-8bd5-b72984219de8,cfd6ab95-4127-4915-a1f0-1e5a65c855b9,d0765afa-ba8a-40b1-8e44-daff68b2a136,d0a153c4-06ff-45ca-aeb2-ab174628b6ff,d0f32d08-f6c3-4a77-aa38-9bed2da8fbfb,d153b2e3-ef42-4585-8d99-c08d72144389,d197f6c0-3009-4b99-985b-c0655fb1499b,d1e9adfb-ae2e-483d-be46-647327df7883,d211582c-11ad-44ec-9b62-f5ec73bb61e2,d42500b5-89e6-4fd8-a76f-4115b5742513,d4689414-aec7-4d9b-88ea-6a79daa88bb6,d46a3b88-0df0-413b-bb2d-171b2763eef5,d4b05d09-f68e-40d8-ae3f-943111418ffb,d559f13b-269a-4178-94a3-184b9383e5f2,d56ab8e1-4deb-42c4-ab2e-59f9031b6161,d593e933-dc39-4655-8b1c-b4693700e64f,d60abd68-aff4-4288-8a8a-920e9b4c549a,d6b9a8d5-0434-4595-8dfd-ec5b60f84526,d6e817e0-c704-434a-9055-5f7b900b0d9a,d83893cc-94ce-46ab-b6d0-9694457139d7,d8972ea1-3d5a-462a-b7d9-111f3a2ace74,d8e1a272-03e4-48fe-aa6e-e9d00e63cda7,d8ebff4b-2466-4bf6-8fa2-b3024fa7640f,d97492d3-c5cd-486d-931b-e83ff264f5eb,d9a95676-ff0f-4102-94b9-bf91d5bc41f1,d9bd6213-9b3e-4d24-962d-a9d104e72557,d9e51695-805c-48b2-8a43-0c5036d68e10,d9f7fa39-d77e-4c97-ae61-67573b99182c,daade695-9d9a-4ec6-99f0-4af73e5c1955,dab47f19-8d22-40ae-9aef-0e187e0dc75d,dbcf008c-52c8-4976-b6db-7b9f07ff2dd4,dcc34359-8f94-47f9-a626-c81c846ccede,dcc83f0f-b872-4784-a0fd-13fdf8cf069d,dd3e9168-8fca-45a0-8f49-1805046f12a8,de0a2731-37c9-4a34-8077-5dabc6dd0f1d,de38ff92-a525-4a1f-82e6-63ccd7ffb1da,df523372-6ffa-43bc-a5a9-01b5fc2a807f,dfdeeb2b-80d1-430b-b962-ee4bed708b05,dfe44945-a6b1-4207-bf15-f8b7366952ab,e01efe6a-fdff-4879-ac08-926a3ef19896,e077d5c9-a917-4c2d-a4fe-2bdadd1802c5,e0e6bad1-4021-431e-9e14-fe534694b251,e13b8747-4a1a-462e-891b-aea97936092a,e199164b-c29e-4c16-8682-8a9e349f2436,e1f0bb52-f0c7-44c9-9df5-19eee99e2e77,e2d68def-73b8-4f25-8d33-dc79b230e3f6,e31dc01f-266c-4a8c-a346-ef63c8011ec9,e4a30759-3e0e-421b-9f99-9a25b48c4916,e5484bf8-9f8d-4a50-83e8-a242b71e5832,e848b4b8-ddd4-47ea-9f9b-bfd9f3c1fbb1,e8552d0c-28a8-4378-b22e-7748bdd0fd43,e8e4958e-3e3a-4cba-8e40-57877ac86c8d,e8fabfde-91e4-40fa-992b-3977a53fd932,e93312ea-d61e-49c2-8b33-5831c908cf14,e9f29708-755a-4608-9a54-13ed1d69f1c9,ea361ccc-cc25-4841-9b2e-17b5d65035d5,ea697a01-dd46-4c3e-8b06-3fea6fa4141c,eaf22c75-2a93-47e4-8979-5d4a5bd9c7c6,eb138daf-5cd6-4987-828d-8cddeea33ab6,ec064e6e-ee4b-47c6-a4b5-eed250581d07,ec2334a3-217f-42cf-bd44-7de11a3392da,ec3d73e9-bb0a-475b-96cc-1a7d8b54594b,ecd0356b-7046-4f9c-978b-aae4f271a8ac,ece49195-29e3-4c8f-9bd0-860567b6a621,ed2f5e50-f207-4056-9c18-cceb3ff4e45e,ee39fd70-4edd-4dfc-bbf9-6755ccaf77e8,ee3eb311-14c4-44e3-91ce-5c7a02f6139c,efbf1b2a-351b-40bc-a0f7-3d6b4ed7eb39,eff88d01-7a8c-46fc-9b8a-e2d3a61a6d55,f1c6a7b8-fb4c-4e39-9ad9-44bea8227532,f245a172-b0d0-43da-920d-9e9f018d323a,f25a4fa8-6aaf-4b03-9d8e-4304927177cf,f326850f-e48e-47e4-9017-d9bb44724f83,f39e13d7-e0ba-442b-bd44-459d810b03db,f40aa2ec-b649-4d49-b066-909499494010,f47dfc43-87e0-4583-801b-4bd548df260e,f50c14aa-0a20-40ec-a5ab-8d641430083e,f5278c91-8825-47c0-9c61-f75c790ff22c,f565b95c-0503-43fc-af39-a1171ea0464c,f5fd5745-cedf-4031-91be-e96d0db61413,f6ed2999-c0a8-4052-b88e-7c0c360607d9,f7f487fe-80e8-4d65-8da4-688c9ea72fce,f81b1e64-7ec4-4334-974a-bf8b8fed4914,f8b42b91-abdb-4659-b05f-971c45200ca9,f900ad3e-681f-4fa1-ac45-8fd2d0228d89,f9e2ae47-8fa4-432e-bdd9-779c59c7eca8,f9f4f55b-a4ea-4cd6-9d9d-c66bfa89ad23,fa8470e2-bf7d-4c83-980b-cfc0e80a5f9f,fa8ab9ff-db98-4b15-91d9-25f071f83b2a,fb049a01-2349-4726-9919-79b54338c6a2,fb3e7d5d-29fb-4d4d-be8c-6d160771fff0,fb8309c5-4c43-4cd9-bc10-4fd0f0536658,fb8900f9-d227-480f-b076-64a602d2edf2,fc17a4c2-376e-48aa-96ef-b94af070735b,fcb77d90-593b-4e57-927c-6ea6cdc1d548,fd1296ed-e9e3-4172-91f2-4e23b6ca9473,fd31f036-a749-41c2-9ea0-572bf1b61c43,fd626aba-da51-4795-bf0e-2b313c347166,fd980b26-32cb-4920-902f-e82efb49d916,fda698de-5726-4bc6-8185-a1f7e20ab31d,fdf8da68-4553-40bf-beda-4546d949b63f,fe0e6cfb-e8d5-45d1-88a8-3db2c63eda58,fe424243-bf0a-4962-a6e8-56d103a829ce,fea0c6f9-df24-4d2c-8df3-01208446e651,ff008209-38b3-4fc5-a6a7-3afe9778c915,ff173648-e693-4128-88dd-29448332ee95,ff43a38f-d7e7-4ec6-8400-c30f5e8ba5b9,ff50f462-493f-4fd0-ba29-f21e94c1ca7d,ff602454-7819-484c-a613-8f31f4d8f6ed,ffdde2fd-72ef-41cd-be6f-7afac18bfef3}'::uuid[]);

DO $$
DECLARE v_fo int; v_fn int; v_to int; v_tn int; v_plain int;
BEGIN
  IF (SELECT count(*) FROM ca_0731_tally) <> 589 THEN RAISE EXCEPTION 'CA_0731 PRE: the plan tables do not hold 589/0 rows'; END IF;
  v_fo := 0; v_fn := 0;
  SELECT count(*) FILTER (WHERE n.yea_count = t.old_yea AND n.nay_count = t.old_nay AND n.external_vote_id = t.rc),
         count(*) FILTER (WHERE n.yea_count = t.new_yea AND n.nay_count = t.new_nay AND n.external_vote_id = t.rc)
    INTO v_to, v_tn FROM ca_0731_tally t JOIN ca_0731_now n ON n.id = t.id;
  IF v_to <> 589 AND v_tn <> 589 THEN RAISE EXCEPTION 'CA_0731 PRE: % of 589 rows hold the old tally, % the new', v_to, v_tn; END IF;
  SELECT count(*) INTO v_plain FROM ca_0731_now n WHERE n.source <> 'legiscan' OR n.roll_call_id IS NOT NULL OR n.confirmed_from IS NOT NULL;
  IF v_plain > 0 THEN RAISE EXCEPTION 'CA_0731 PRE: % rows to update are not plain LegiScan rows', v_plain; END IF;
  RAISE NOTICE 'CA_0731 PRE ok: positions old % / new %, tallies old % / new %', v_fo, v_fn, v_to, v_tn;
END $$;

-- Stored yea and nay counts set to the journal's on every row of the roll call.
UPDATE essentials.legislative_votes v SET yea_count = t.new_yea, nay_count = t.new_nay
  FROM ca_0731_tally t
 WHERE v.id = ANY('{00a11ff1-eb0f-432e-bb09-ae42e327ba6f,01555c0c-77c2-437f-a9db-c8924f0d261d,03414b74-8872-412f-8791-65eedb8e1323,0359c256-cf3f-41d7-8f9b-bea84f81a98f,039a572c-103f-4fa0-9de7-00fa5305562a,04f2819d-1f74-4f79-926b-a95499e8845a,05343472-1964-4a93-8450-19e81d6873c1,054aa380-fe81-4f86-a13f-61f5a62809aa,05bde4e6-fe78-4aea-a30d-52bd48f52d03,06ad64c5-51c6-46bd-8508-b444addeaa65,072ff412-1a5e-4eea-b6fb-30af600dcf54,076a5e2e-3593-4b16-ae67-dffa33012aee,07f98c75-5dd1-4ab7-975f-62fe52b10ce2,08578197-2ba4-4553-8918-456646e78166,086d0100-6135-41cb-9400-730f4e07e30f,08919af9-c181-4afd-b42e-63ae8d3443f9,08be83f9-b76d-4d59-b846-1b9836c818ae,09c33196-43b9-4b07-adcc-33b41964860b,0a5662f3-28d3-4740-90bf-ad1a92356e61,0a678b60-d747-4d71-8842-7f15f295a7fc,0a67b502-4485-4028-8b52-f6d74284868b,0b5c80ba-2c2f-4d66-ad1b-b06ae17ae7bf,0b86d6f2-5d26-439c-a601-3d0064d3579e,0bcd25a3-65e0-4d1f-9316-1861baa60a6c,0be36c80-2055-4ec9-873e-54a7dd1f87ff,0c106232-bc7b-4ac1-a120-eddfa17bda8c,0c716d04-cc47-4a5f-a70d-66394d31defa,0c8e304b-cbee-4ee3-9cc3-9ed72fdc719a,0cc3037a-614a-4e70-8bb7-a39f255f3492,0cf8d6a6-5952-41ad-a698-2baf1e35380d,0d76b7f2-7471-40c1-a46a-26d76aa2edde,0e542c15-8881-4b24-bfd0-6c33b03f42a3,0ed9c79e-283c-4a22-b495-c82f1da1162d,0eecfc95-5b77-4b7d-8629-9edfa64b3c7b,0ef4251e-cbf8-4356-9326-3e5c367143fc,0f61d2d7-64ef-4f27-bd8b-44955cc42720,0f658512-0e4b-4f27-bc0f-9bed6ac5f575,0f8d5c6a-48c7-4e80-99ed-6830aa6522c9,0fc4cde1-8018-4b86-8157-6d2f1137ac60,105fa112-49fb-46f3-b284-6b2eb8bdb163,11066420-326c-4c18-817d-d0f276d726d0,128216e1-253f-4b07-a72f-1f278ddc66e6,13568cc2-3880-4758-b0ec-d0fda810c81a,139bb69c-fbf1-4453-bf6c-aac39d84337b,13d0466b-9cbf-45f0-a507-eadaa591bfdb,142fd3a5-93f0-46bd-8eb3-b3b37e531b28,14d49a66-f615-4139-884c-f267c1a28769,1560ad4f-42c9-4b92-837a-db12e38a2961,16585a79-990a-4044-b358-11355c1bf84c,16635051-fcbe-4093-ad90-fc4e7d469772,1702e0b9-3178-4e19-bfd3-e412f99360e3,17262379-9582-466d-b598-0e2b9fe0f5bd,176dea1d-97da-468b-ae99-b9e7ef0246e6,17bddf7a-3c46-414c-86d2-44a622ef948e,184a833b-d50a-4aee-8f62-8617f525037c,18664c21-1dec-456b-9ce9-4737b2bcc73c,190e19f0-6243-498a-a892-b0488b8e311d,19360f29-5adf-4c93-a9bc-c7cc7a85f988,1945fd2b-d66c-4799-868b-9d203a9e5c1f,1a227f3f-bf4f-4655-86df-fa9f9370adeb,1a79311e-be3a-4a17-8db9-553ec418e371,1ab5a76a-3fed-4feb-a20e-b3b704461164,1b3f4c20-25dc-4a71-b00a-caeacfa4be5c,1ba4f2f2-1e2e-45fe-8c0a-d1f78b57c431,1bdf25cf-9395-4bde-913a-f2ff50c37b8c,1d76aa73-014c-4813-8511-9886e1ccdd61,1eb50e80-f760-4df4-b43e-e1fee66e4307,1fb14e0b-f7c7-41cf-a843-407e52487332,1fb2f75c-f3d7-4984-9a57-df0f7c1a8821,1fb96cfd-d760-4c13-866e-0d7296aacfe7,202e7ffe-2490-40af-9109-89ede52a754d,203e704a-0795-44b1-92b2-c5fbb616edc5,204a80bf-52ce-49bd-ac45-8752458ad86b,21700dc6-a551-4e66-ad52-e0430c1d3099,23659693-20a2-4e9d-a762-0cbf5a290163,23f73146-4b98-49e5-9ef5-c21ab32eeb26,2476ba01-f8f2-452e-b407-b73c8bff3241,24cd06cc-c626-49a4-baff-eaa41279db97,24ceee6a-6775-4fbe-aef4-f07ed5468de0,24fdff51-9682-45d3-b2e9-5bafca48d373,25d7e599-4d48-4a0a-b7f5-df79cd8a3d83,2649586e-5b27-4608-87bc-b4b846600962,26d57572-689f-49b4-b00a-553b7d4984da,27afacfc-e937-4cd0-8877-ae0d2076a619,27d41ebb-f36e-44e0-88a8-970a0cf208ab,28055439-e537-4d09-b0c1-b2fd158e4bdd,282669ed-ac0a-4709-9bc5-6ac397e9ca7d,28267dc0-2b3e-4931-9416-569a58bace32,28ca4aea-7a36-433c-9832-0868fdff384c,296f32e8-b8d8-4e36-a817-a8bc1b318d0c,298cbeee-ac75-4535-b38a-5d200ffe2743,2a00641a-17e7-437a-90fe-3740e8d1904b,2a3159a9-4ea5-406b-aeae-93594f05c2db,2ada6910-50d9-4b8b-a2fa-027beccce228,2b64d69a-762f-4917-8535-537857d24e3d,2c309ebc-53af-4cfa-9901-f8b7c87ff9f8,2cd72e5c-b5ba-4f02-aab2-cc3148fff4fb,2d9c2971-e017-4606-89a4-977f26678866,2dea31d4-06a0-45ea-a66a-15c42e428448,2eb638ef-2594-4ad1-a743-aa0a4b5491f9,2f469712-e7a6-44f1-9310-977a21c1de7a,2f4f321b-1f48-421a-a686-9e6f05eeb63b,2fa09ee4-6b8f-4ebb-859c-19ef32d8f59b,2fde802a-6a61-4015-a979-e26bb33dc4d9,300481cd-6253-4f19-8ea6-fae3647cefe0,3029edc4-9d75-4953-b8be-6a9abd9b7f32,30954f9e-1b5f-46c3-94c9-324df5767b58,30bdbd1f-4ad9-4b86-9cc4-6ee7dbb3f6e1,314d1db2-ad97-4889-a5f2-3aa5dfcd6ce4,31509cc9-a830-450b-86f2-3d7d1bd37cbf,318173ec-3395-4d07-8fd8-75cd6da5b06c,31b05e72-6ee0-4fcf-a917-b642f6c771b8,324b90fe-51bf-4084-99af-b4db163ca424,3310960c-a26c-4360-ab6b-cce07d1c4c02,3322e0cc-ea22-4135-b937-5f4173b5a2c3,3332e5e4-4c18-4715-af05-d9384b0399f9,33da3107-9836-41af-89fa-0ead7458fc66,34038c77-ed45-41c9-a7e2-319a08c3707d,341e330c-4fed-4c87-b990-7954f060651d,34684ab0-713b-454d-b98a-46902a5024b4,349cc89b-9f14-43d5-bdf8-2d95fc7d1703,34a592d2-d8fe-4373-8ff7-567e49e06143,34e47912-3938-4f9b-af4e-ba8fc1e1f04c,356312ea-4866-413f-9e13-dc02cc0bab38,35ad119e-dd34-4ab2-86b0-60a7dd6a0833,36fe5586-37d3-42f1-83ec-870a135e8bdb,3708ccb8-7ea7-4ae7-beae-2736bdb8026d,37763760-272f-4f43-b69d-db64f7d247ec,377d9360-8f05-4ff2-8a62-aba0925e2b66,37a28679-14b0-4cf2-b561-f944064781ab,37a870b7-f72c-4fd0-8975-2d18bff22b1f,3803ea78-5933-4614-98b0-58ab374969fb,3831d9a0-f61f-4c89-af73-3b23771ebf31,388fc851-c911-40ea-ab28-30318c5288cb,38a98b88-0bc7-45a8-91e3-09920436bcc5,39cc9747-39c9-4e88-8410-d7e2ae0a65f1,3aec1e5d-54da-4a6a-b579-3161e4a1b8e5,3bb46a0a-dae0-44ec-8c1d-f593d551572f,3c36be4a-9826-471e-b388-9f75415dbb9a,3c50b143-ba9a-4fe7-8129-5149129dc3f8,3d3c7166-4841-41d6-a815-e3b069e7d2a5,3d6a9ab9-3622-4bc3-8753-278c13bd8f8e,3edab404-c4fa-49eb-9aa1-f01a381e96fb,3f1123bf-de6e-4658-b134-183afebb4da2,3f69489b-1115-4372-9430-ca50a535e3cb,3f87d71b-ad46-4087-9532-1431e71693cf,3fbb06ee-7e9a-4257-93c1-4d0fd7b3cbe4,3fe36d91-96cc-49d4-9e5c-17e452cfaaa4,4027d1a1-a0a8-45c2-8f5b-522645e91a69,4028c357-42bb-497f-8638-2e6a57e022af,40eed0b6-51e8-418f-900b-6e8a350a7c13,41c28f58-476a-4ebc-af13-f547eebf6d87,41fef264-5276-422d-b080-3588aa5f3151,42046788-15cf-4339-a28f-d032d13d9293,420d1ced-a5a4-4313-a38d-37ccc21d848c,4251f6bc-115b-4f7d-b0ab-a012e886e045,4288c028-48cc-4627-b5ae-2ace56dccd76,42fbe2cf-9611-43b6-8a04-31de749d6605,434d0f01-96b3-465e-89da-e77f20f410cb,435ff418-a2b5-441a-8be8-8703c754abb9,4411e309-c306-46f2-964a-acdb02f05157,4465bbcc-a8cf-4f0e-938f-0837e6692298,44951f76-1cee-4299-9ea9-ca261109e3f4,4578ec77-5b6a-401d-9bc2-ef5a3d16ad55,4595bb53-0a17-45bd-8b1a-1adbe243a419,4714ba66-ad6a-4e78-9104-7eea5c52e7f3,47df1b71-f4e7-4bb8-9f6c-babe3e8faccc,492823bc-235c-4d24-a57b-d3db2fa74ac2,49443056-c59e-4973-b07a-e6410f56d3f8,4979984d-d79f-4fb6-88e3-10a6919703e8,4a3493b9-2e1f-4ec4-848a-375cee845df1,4ab44c5c-e638-40db-bc9a-c981f481ab15,4b1a6e93-4fa4-419b-bc8a-1786326ab4a9,4bb093f4-5a61-4769-9504-baebf6f61f2f,4cd68c08-e4d0-4c2c-a16b-0fcf07f57902,4d71776f-f5f8-47c3-a5d5-4f0a40fcf09b,4da012d3-1955-4304-b485-d05924f02c21,4db21e78-4562-4306-8bf8-9adb52c2051d,4dccac14-eef1-4f2c-b3ee-31d7c04913d8,4dcf39b5-ba68-42ee-af86-512ad2dc7148,4dd45650-0536-4cbf-8736-afeebca90235,4e2735db-f38c-4a98-bf64-b71b9676423f,4e865002-f852-4f6f-93b9-6627e7673975,4eaab493-a5c2-4a5e-a186-22f87ea60890,4ec57195-ece2-4679-af49-8f594ec03eb4,4f11c5f5-9803-4370-b0f2-b181f13092bf,4f69d1fb-25a7-4dfe-8356-95f928ae8eab,4f7813ba-5afd-4867-8ce3-d65a7976f549,4ff65062-112a-426c-8d57-83577c88cabb,50deb0a6-f85a-4b64-9925-07e2f84caa42,50dfa21a-802f-4fb5-beb6-5d70055ea553,511ccf8f-0a8a-4e86-bd01-32063bdafc7a,5142b8df-0fc3-458f-b708-b9b5c3aafee5,517946b3-9ec7-4468-9d48-eb0c24601fc3,529784ab-e7c8-4085-9597-3b2fe0fc80c3,52b174e8-a31f-4f24-b449-28e61c8d0b7b,52bc7e35-a26d-4348-8030-624a3ba3f2e4,52f8aebe-2836-46f9-996a-1680089b9611,545d26b7-3355-465c-948c-239769c877f7,55c7ac9f-bbc3-496a-889e-284b07c0cfcd,568ccec2-ca86-4cf7-a03f-b21bd0782b4c,56ae3c15-481e-4cd2-b9d0-880678cf73f6,56eb9c35-16b5-46d0-abdb-d1ce45e8ecc7,575c3b6f-00ef-4763-a284-4bdd53a1c703,57e797ba-febe-47e4-a6ab-1e3fa8063290,5865a967-4eb4-448c-9c07-73a4ac2b3e65,59f6c76f-e730-4cbe-82fb-924148620b3d,5a00b851-d9d6-4b46-a34f-bf2f1ae52824,5a215029-f3cc-4001-afbb-25f8a8676851,5a4ddc48-1dd1-4182-a6e5-b889cd2b8bb1,5ac64939-6b10-4d42-ac6e-b5234093e2e4,5b120a0e-c5e2-4ffa-8f2e-9ce17fe8f91b,5bbb28f6-90ba-4604-8d74-aefe4bc70927,5d3e7364-a0e7-438e-a747-c305b617a3b1,5d925c03-4047-4189-8e6e-898a0d27440f,5da855a3-9fa1-4ece-bcbc-b1bf025abbac,5daeb9a5-90d5-4fdf-a615-3ace62e9a013,5dbfe126-54ac-4a14-ab53-cf2c392ee861,5e2b65a8-2a1c-485f-ac78-ae32b5bc0405,5e774607-ae82-408e-ab97-0875e411199a,5e963721-0f91-4dd6-933c-9118ea2fd1db,5ebb57e2-5337-48cd-b7de-f79fd55b0205,5ed945d0-bf84-46f2-955c-752460033e87,5f6f4150-badb-4b77-9ba3-cbc0ca60b370,5fbb75ae-955d-440c-a3a9-20fc80695c2b,5fc43bf3-3c3c-4d36-8153-25c52f16ffa0,615409b9-deda-49f5-b66a-986bff9c11a4,61915662-c41d-45f3-88c9-f56df3aab4cf,61e0777d-5d73-44a1-976b-c3c2e6698a3e,6223cf56-e1ca-4d88-abfa-32d37d9424b6,62aaf357-a101-4b06-8a57-2448dc714e37,62ad5084-2446-406f-95d0-9178a73d6112,6320915d-d625-4806-9c64-e1130533f0fc,635b95e1-8d42-4aea-af76-d9e1a7faf7b1,636ef06d-1bb6-4d74-af5b-d76ec53f5816,639eda66-511c-411f-9ca8-6e8712e5c23b,648bfb7b-fd7f-4382-b3d8-0afd45db47a2,64af49fd-229b-4dd5-96f4-b2048a54cc50,64b6ed2e-d4f2-4c32-b12f-3499073f23d6,65157c66-547b-406d-bc1c-d540583f43b1,6638d6f1-7a94-4da8-9936-a527387c1aa1,6674aa09-b229-400e-a6b9-768f7668dac9,66f0f405-efcb-4ed5-979e-257899511edd,676950af-b268-48e8-9cec-bd5f32b09147,69084154-3ebb-4c98-918b-880a3e89c161,69ae69b3-7d64-4692-bb07-78248d94b472,6b36a2a3-d701-42bd-a22a-7f87805e8deb,6b3c0215-fd55-4810-8842-c825806e61bf,6b82f51b-93c3-45ce-9262-3074a836b592,6bb7d8dd-8079-4530-a4a2-d9e3e06586b6,6bd5049b-863a-4559-a8de-edb8f39a74d7,6bf1b462-255d-4b65-a837-cc9d8362c428,6bf91dbb-bc0f-4144-bbfd-e9dacd9c1df1,6c2e1f3f-6606-4d6d-8a0b-283b075f1af9,6c32fd9f-c50b-44dc-8926-80e028cb7dda,6d7ca52e-91aa-4b21-898e-a9271aeaccd1,6ee91f2f-893a-40f7-b484-3bd55e87bf8f,6f07c8a6-e76f-4746-b5e5-7a77dbb72240,6f0cc4fc-68be-4603-9d05-c388908b7824,6f80bcda-3c1e-4300-9531-bd1b81b3d25f,6f9e6ddb-02f8-427c-97de-bb46ae882e65,6fe9edc1-0624-4200-b831-01935bfee4ff,7045af6f-8994-464a-8116-b838b61b0844,712e90bd-b122-43e2-b316-fa7c102f17ad,7147ac1e-c47b-4652-a213-2195e1ba5751,72399a4a-9427-4d46-9e11-184b4b6b17c0,7251ec11-e414-422e-a8dc-6a21a98041ae,727470af-4e4f-49b2-b8ba-47d8af1bc8a6,72acc417-8d14-4ef3-8c5d-72e508a6774f,72c10bc6-3931-4d62-9fdf-dcf106981b51,73728450-1351-4d76-9fba-acc805523ae8,7372dc18-e0d4-452b-8b47-499993cfc2c4,73f4a999-2315-49fb-9e39-0b2f84d1749c,7426d439-a188-4878-aa11-41b4d4d5244d,746a8061-f8d5-4bb3-93ef-83d9e1c496a6,747ded35-f48f-4013-9947-e93046a84931,755527b2-ac10-4e60-8e7d-9bf9d00cf01d,75bec232-02ef-4b89-b50e-2e54dbf13bdd,75fb5f4a-ffff-4bf9-b71d-63b3b76933e3,760270a6-4179-4385-a4d5-15ffbf28d539,7634a38f-4542-41e7-bb5c-aaab44ca89d3,763dadb7-9e78-423e-a2a6-ae5a2a9efe3e,776402ad-9026-4f80-abad-67fb1625f584,7a1cc179-764f-42fa-b5c2-adacec8cb8e0,7b4e0c0a-10df-43d2-bf3e-4d6e8bdc3feb,7b8be4cc-ff42-4fb6-b7c2-d6233f7c5d9c,7c2d7954-53d5-4546-8e6d-83a13def436a,7c6d4afc-6f91-4dee-a739-3027c880d602,7c9148ee-a4fc-45c0-a52b-8162329dd29d,7ca8f187-5d85-424b-825d-9a3f233d2092,7ccec2ba-e081-47e1-bc50-d95ac2edc263,7d99c136-da49-4df0-bf29-24c7b77bb0bb,7de1abd9-5db4-4c05-98cc-d609e51b94cf,7e0440d4-0622-4721-9e3c-11c5df6ee0fc,7e98c322-1853-4166-b1a7-786734a3d432,7fc861cc-2b97-4aed-8f22-d53d9edc2e32,7ff119bc-2998-4809-b2e5-bf531466b9df,803645b4-d908-4eaa-84bb-6a8246b0a18c,814f879b-3093-4464-91eb-07f81c90e3b0,81aa82dc-12e6-48a0-bb6c-820c11ef7efa,81e63681-4deb-49a5-b178-6d850f41fa41,81fc0aa6-26f2-472f-bc86-195809babea8,83516e31-701d-409b-9fe6-2a69a6c64cbf,83e114bf-ad6d-4242-9c95-176a3ae9a138,8682d93d-4b4e-4c75-a25a-370dd1310d18,86c78aef-15d2-43ba-a3a4-cd24977b7244,86cbe0c7-d531-4733-b955-a74cb89a52ee,874e5fcc-f336-41a6-82f3-581ada4be6c1,87809777-1c17-47aa-9d0e-8e91708e918f,87a4dd84-41fc-476d-b17f-f4a7d95d2d55,87e1d343-2ed4-476e-bbef-96e7faee1d88,8963e135-a67c-49f8-9c96-70f7df8acdd9,8a12e490-efcb-42ba-91aa-19121267e03b,8af0c984-d3ba-4a95-98f5-396febef2d95,8c9f7857-e5db-4908-83de-8d7f50de754d,8dade6f7-260e-4707-868d-da0bf1d6ef5e,8e7e1dbd-02c9-4318-a054-2b4744f50401,8e84f432-96a2-4f1c-b31f-616cfa47f301,8f28f058-5511-4e1e-85a2-2bc5322162dc,907d8b21-3db3-48b5-b745-b3dd57d16341,90fc3de1-c339-43b9-8671-e1c3c8d97881,91121937-a6b9-4d3b-b595-edb4654cfc22,9158f7df-43c7-47bf-a786-42b3f79a3d3c,91dd1485-d194-49ef-ab82-25fa548743e9,922ab828-5d9d-4eed-a523-2760f7dcc4fc,9238d72d-e4b8-4e04-833c-940dedbb30a6,9314f634-b3c7-4a0c-bdd2-52dea1afd32d,938c8ee7-7dbd-49c9-ab49-8b8dca7b9bd6,942ce14b-fcdb-4fc4-802b-de05ba07980d,94d18866-98a3-4597-8249-f8389afa2108,94ffc55d-b357-4197-8e13-668eda1c74e7,951a2146-f055-4f68-89d7-93b1d5ab87cc,957f0cad-d358-42ed-b505-58165ec4e00a,9598ec72-e61b-40dc-b08b-9d4d75f9c96b,95dafd2d-ae83-415a-9c53-6a9036393588,95fe0e1f-a02d-48e6-a2d4-3f1cbfa88edd,96f44abf-a6f5-4fe5-8d1d-bf2e5a4c8bc2,971ec205-2d79-445a-b839-db833f81a41f,977e1593-79d1-496a-bf14-e2df838aacb0,98011c1d-0908-46cc-9367-87e4af53ec8c,982062c9-9d2a-4bbb-b505-752a740fd64c,9977b1a3-ec5a-477a-825d-bd7aa75bc6c5,9a26c05f-e37e-4746-811d-c4e63fd77a3e,9a6b99c0-176d-45c8-bc15-04a02b8724f6,9b0b5526-a22f-4e82-a002-f106e0eff56d,9bc74689-256b-4e82-b60a-495aa75583b4,9c1a6361-f374-4dd4-8de9-c4672de63b69,9d0615ef-b7cb-4a40-8204-64a48e4c18ad,9ee05e0e-53f1-456b-b7bd-c579a58b48e0,9ee08377-db96-4336-b961-b17ff2cbb801,9f36b4a6-ec9b-4b41-83d0-ab74a104fd6e,9faeec33-8a37-4ac2-907e-acdd47791021,9fe02a8e-5963-4f0e-9c5e-fd8b68cd5aae,a00408c8-d0c5-42b2-9b08-ca00abe22872,a0061181-f008-4c3c-b892-d528a500a1d5,a03f3a7e-62c1-4772-9426-a8603f3e4cc1,a09a0420-872f-4fb6-8eed-2b9fe986754d,a194e063-bbca-4c64-b184-71edeeb2f88c,a1de0c6d-53b9-4349-ae7a-c726568442d6,a20b0c24-0104-4031-88e6-5c8365ba745a,a2bb7b49-e015-4316-8256-04de5c3808b6,a326cdff-1660-46f7-85fa-1ed4dcd8871d,a366d19a-6888-47a3-9271-a7d476bdbdd2,a36b645a-ade9-4d04-8205-fd5e15f3bc0f,a36ded95-ac19-4d2e-8d9f-e4430fd7e15b,a43eccb0-25d3-4af2-a9f4-f1435d164da3,a4820497-8ad4-4fb3-a2f7-b302b358cacc,a4a5f838-593d-4d4e-a952-ca7e6804abb1,a5360d36-85c0-4b6d-b343-a5294ea1391f,a53e81d3-5041-451d-8f09-29d23dae5e37,a633e361-6477-42ff-871e-90044d99f662,a6cb52ca-aeed-4162-bbf7-f601fa0629e2,a73a3af6-0f65-4e72-8d05-2a50d17530ae,a75d451b-932d-46b1-a09c-4e953549abd9,a77d306a-1ecd-4ce3-ae88-1c77d6f8dc9b,a84f95cc-e786-479c-bd52-b197da31f4df,a91b80c1-5c9e-4775-aafe-5d79f01e83ec,a9307901-efc2-4118-8b84-a89b3acbf40f,a934fd27-c2d7-4d17-9469-44ff474ebf93,a95c5d03-0c01-4e82-bfbb-571980b29a14,a9dad7ba-c0a4-4098-ad9f-e9500986fab2,a9ddd8c4-7ee5-4114-b0ca-f8fe5716ee6d,a9e9ee84-c3df-450b-b539-e5f595e41b34,aa05db5c-c70a-4f33-ae6f-c17f916c6e88,aa8103a4-3d44-4ade-a904-0dedf14d0f48,aa81f507-1772-4eb4-80f3-5937969550c9,aa9ab5b7-39ff-4fb9-9ade-5008422f924a,abf5fbe5-b5fd-4989-94f9-9047cee1c9a1,ac110e93-332b-4d66-8b03-8bb240107325,ac2bf158-5e65-45ea-be09-89feefa82101,ace1c95c-03b0-4866-bbe0-5528cfd071e4,ad5949b3-0b82-4b69-b448-9dd5b1e917cf,ad6573c3-471e-4a57-a839-d393b43fd75c,adb439ea-9edd-430e-9775-0f6037e94193,adbe0605-fb89-4b8e-84b1-69dcfdc50585,ade7046b-58c6-472b-adef-89f9df9c138c,ae14d072-0858-4ceb-9cf6-d452cd1b561d,ae97da2c-7298-48d6-a85d-40c7195a537d,af464357-a774-4ed0-974c-9bd34f254588,af4bc4c8-c519-43b5-9540-77debd5cc6ad,af8dfd0e-28d7-4efe-aafa-0538a85d675f,b003f154-ce70-4677-9612-d973ad48482f,b03731e0-6d5c-4eb7-ba35-ca5e9dce92c3,b04ea65e-c22c-44cf-8972-ff87a0fe5234,b2ef5e7e-9f82-4022-9285-539aa008cea4,b2fb8204-8ca4-4929-a516-6cecfaf3c72a,b3a9483f-4f79-41a9-8619-ec3fd906a8e2,b3bf68d8-fbf7-468f-8ca2-84f75c24ef4d,b44f5032-a2a4-4316-97f9-8c5ebfee8f23,b4a0eccb-433d-4bb8-96f3-ad86cdbc0bec,b51137c5-b762-42c0-9757-3cabc87a9dfb,b52c9141-8735-4a9b-ad6d-78f7bf09b639,b55fe8d1-2e30-420d-b769-8b503a9e67e3,b587e07b-687f-44de-b879-1c76e4272530,b75f35d4-4d19-4589-8c1f-2a800275136c,b76201d1-a9bf-4c2f-a7c4-5752c0921577,b7714df6-71cd-4213-be3a-b054b91a2673,b7867b89-88dd-4e52-b269-9e3c44a2d59e,b843840f-ce6c-4919-9d42-1dcca65409b5,b8a9e3d2-628c-42e2-b90d-724478391aa9,b8bc891b-a9e4-4efe-9443-999f1db66306,b92398f0-6a99-432f-b51b-7b384470b621,ba221a56-a792-4370-9f91-d968ac7c37bd,bae0bbf4-5492-413b-bc3b-67dd101785f5,bafc5c00-c898-48cc-b178-622178860a59,bb215fd0-b841-4efd-a75d-2051f9654095,bbc4d9f3-3a76-42ab-a637-b935229f7ff5,bc3e5533-9bac-41b7-a0be-7d787f44c7bd,bca53aef-85e7-4f60-a42c-ac9af85ccb21,bd359809-969f-4a67-ae69-c2046cc60e22,bd63f4a8-7dba-4a6a-91ef-9ba1f3070d1a,bd8c4695-0e30-4c7a-80f5-ab86008e64c4,bd9d335d-fbd1-42dd-8e21-08de26f8a91c,bdd2ceaf-263f-45db-93c1-6ab23edfe5d4,bdff36c0-2f03-43ee-904a-8bf2fb8ed13d,be0ae686-8a24-4ad0-8434-3c80e4ca106a,be258901-53f4-4981-bc5c-4bf155491622,be4c2599-889c-4b01-9617-4fd9be09b034,befd539d-e9a7-45f7-90c1-52daff9e2d24,bf787407-f120-4c31-9f6e-8f00af0363de,c09b446c-1308-4981-8973-59d333338434,c10780d8-98ef-46b5-be76-1dc5481f5ae6,c1158019-94c8-4944-9d8d-cb3d72308bb8,c130d9ca-663c-4477-aa8f-6e7575ae2b91,c2dcbace-fdce-4105-b9be-cc01f48c44b8,c381561f-96f6-4852-ac67-c4dd81e593a7,c3bca12a-f538-43c7-8e4a-a7551c12970e,c42c5cc5-c841-401a-9e40-43bfb5909f15,c4881239-41ea-4ffd-b649-cc433968c3c3,c4b01200-2f85-4cdf-95fa-abaeb2194f96,c4bbdc3f-bac8-4c69-b8db-d2903a047075,c4c3d13a-9962-44fe-b307-3c9d75614463,c539931e-e1a9-4948-b0a1-2da42bc2eb23,c542a4cf-0291-4265-acca-634d1ac1396a,c599e32d-7eba-4d5b-a622-109732aff739,c5d39a79-e1a9-4dac-bfbe-adc820224223,c644bb4f-9baa-4c26-899c-308916c215cc,c753ffc6-44dc-4d26-afe0-e0d18d8298bb,c81b7ac4-e221-4c79-a3cc-5aa7022af944,c84afab6-0dfc-4d5d-8282-ba2cc2e2596f,c876d315-0078-4cc5-bf07-a480bd30383d,c87c8a87-f8fb-48fb-940c-32d836ac9335,c8dbb09b-533c-473c-a852-77cd6ef7f3f5,c9534a53-dfd5-4089-aae6-e4f70b7f5243,c97aab99-9cb4-494f-abbc-73c2c826a76d,c98eca72-f874-444f-9f0d-31d8b8b75e7c,c9b84a32-b3e8-4aa6-b372-57fce0375af3,ca2e7ea0-582d-4ec8-8fb4-dcbfa8e0cb08,ca6296d2-882d-435b-bde2-cd2b050c2490,cb646ba1-0665-4c62-b33b-84c4a0564d49,cba6d2d8-cdea-4eea-b6ac-d6b2accc8c8a,cbbad944-0f66-441c-a25f-20a6a17457a2,cbc5547d-7e91-4f18-9032-a18211f935ea,cc2a6a5c-3c26-4b02-8a34-da0a6c366c05,cc2f7e17-63aa-4f2f-a658-20a86e627c79,cc40e3c5-17db-4e4c-8bca-6a936eebfc31,ccd543ba-79c0-4c2b-994b-3a298c3e4b27,cd04989a-1b52-4628-9d67-55a82480320a,cde75d4b-5bda-4c86-8270-b77203e0f17c,cdec693d-4555-4646-8bd5-b72984219de8,cfd6ab95-4127-4915-a1f0-1e5a65c855b9,d0765afa-ba8a-40b1-8e44-daff68b2a136,d0a153c4-06ff-45ca-aeb2-ab174628b6ff,d0f32d08-f6c3-4a77-aa38-9bed2da8fbfb,d153b2e3-ef42-4585-8d99-c08d72144389,d197f6c0-3009-4b99-985b-c0655fb1499b,d1e9adfb-ae2e-483d-be46-647327df7883,d211582c-11ad-44ec-9b62-f5ec73bb61e2,d42500b5-89e6-4fd8-a76f-4115b5742513,d4689414-aec7-4d9b-88ea-6a79daa88bb6,d46a3b88-0df0-413b-bb2d-171b2763eef5,d4b05d09-f68e-40d8-ae3f-943111418ffb,d559f13b-269a-4178-94a3-184b9383e5f2,d56ab8e1-4deb-42c4-ab2e-59f9031b6161,d593e933-dc39-4655-8b1c-b4693700e64f,d60abd68-aff4-4288-8a8a-920e9b4c549a,d6b9a8d5-0434-4595-8dfd-ec5b60f84526,d6e817e0-c704-434a-9055-5f7b900b0d9a,d83893cc-94ce-46ab-b6d0-9694457139d7,d8972ea1-3d5a-462a-b7d9-111f3a2ace74,d8e1a272-03e4-48fe-aa6e-e9d00e63cda7,d8ebff4b-2466-4bf6-8fa2-b3024fa7640f,d97492d3-c5cd-486d-931b-e83ff264f5eb,d9a95676-ff0f-4102-94b9-bf91d5bc41f1,d9bd6213-9b3e-4d24-962d-a9d104e72557,d9e51695-805c-48b2-8a43-0c5036d68e10,d9f7fa39-d77e-4c97-ae61-67573b99182c,daade695-9d9a-4ec6-99f0-4af73e5c1955,dab47f19-8d22-40ae-9aef-0e187e0dc75d,dbcf008c-52c8-4976-b6db-7b9f07ff2dd4,dcc34359-8f94-47f9-a626-c81c846ccede,dcc83f0f-b872-4784-a0fd-13fdf8cf069d,dd3e9168-8fca-45a0-8f49-1805046f12a8,de0a2731-37c9-4a34-8077-5dabc6dd0f1d,de38ff92-a525-4a1f-82e6-63ccd7ffb1da,df523372-6ffa-43bc-a5a9-01b5fc2a807f,dfdeeb2b-80d1-430b-b962-ee4bed708b05,dfe44945-a6b1-4207-bf15-f8b7366952ab,e01efe6a-fdff-4879-ac08-926a3ef19896,e077d5c9-a917-4c2d-a4fe-2bdadd1802c5,e0e6bad1-4021-431e-9e14-fe534694b251,e13b8747-4a1a-462e-891b-aea97936092a,e199164b-c29e-4c16-8682-8a9e349f2436,e1f0bb52-f0c7-44c9-9df5-19eee99e2e77,e2d68def-73b8-4f25-8d33-dc79b230e3f6,e31dc01f-266c-4a8c-a346-ef63c8011ec9,e4a30759-3e0e-421b-9f99-9a25b48c4916,e5484bf8-9f8d-4a50-83e8-a242b71e5832,e848b4b8-ddd4-47ea-9f9b-bfd9f3c1fbb1,e8552d0c-28a8-4378-b22e-7748bdd0fd43,e8e4958e-3e3a-4cba-8e40-57877ac86c8d,e8fabfde-91e4-40fa-992b-3977a53fd932,e93312ea-d61e-49c2-8b33-5831c908cf14,e9f29708-755a-4608-9a54-13ed1d69f1c9,ea361ccc-cc25-4841-9b2e-17b5d65035d5,ea697a01-dd46-4c3e-8b06-3fea6fa4141c,eaf22c75-2a93-47e4-8979-5d4a5bd9c7c6,eb138daf-5cd6-4987-828d-8cddeea33ab6,ec064e6e-ee4b-47c6-a4b5-eed250581d07,ec2334a3-217f-42cf-bd44-7de11a3392da,ec3d73e9-bb0a-475b-96cc-1a7d8b54594b,ecd0356b-7046-4f9c-978b-aae4f271a8ac,ece49195-29e3-4c8f-9bd0-860567b6a621,ed2f5e50-f207-4056-9c18-cceb3ff4e45e,ee39fd70-4edd-4dfc-bbf9-6755ccaf77e8,ee3eb311-14c4-44e3-91ce-5c7a02f6139c,efbf1b2a-351b-40bc-a0f7-3d6b4ed7eb39,eff88d01-7a8c-46fc-9b8a-e2d3a61a6d55,f1c6a7b8-fb4c-4e39-9ad9-44bea8227532,f245a172-b0d0-43da-920d-9e9f018d323a,f25a4fa8-6aaf-4b03-9d8e-4304927177cf,f326850f-e48e-47e4-9017-d9bb44724f83,f39e13d7-e0ba-442b-bd44-459d810b03db,f40aa2ec-b649-4d49-b066-909499494010,f47dfc43-87e0-4583-801b-4bd548df260e,f50c14aa-0a20-40ec-a5ab-8d641430083e,f5278c91-8825-47c0-9c61-f75c790ff22c,f565b95c-0503-43fc-af39-a1171ea0464c,f5fd5745-cedf-4031-91be-e96d0db61413,f6ed2999-c0a8-4052-b88e-7c0c360607d9,f7f487fe-80e8-4d65-8da4-688c9ea72fce,f81b1e64-7ec4-4334-974a-bf8b8fed4914,f8b42b91-abdb-4659-b05f-971c45200ca9,f900ad3e-681f-4fa1-ac45-8fd2d0228d89,f9e2ae47-8fa4-432e-bdd9-779c59c7eca8,f9f4f55b-a4ea-4cd6-9d9d-c66bfa89ad23,fa8470e2-bf7d-4c83-980b-cfc0e80a5f9f,fa8ab9ff-db98-4b15-91d9-25f071f83b2a,fb049a01-2349-4726-9919-79b54338c6a2,fb3e7d5d-29fb-4d4d-be8c-6d160771fff0,fb8309c5-4c43-4cd9-bc10-4fd0f0536658,fb8900f9-d227-480f-b076-64a602d2edf2,fc17a4c2-376e-48aa-96ef-b94af070735b,fcb77d90-593b-4e57-927c-6ea6cdc1d548,fd1296ed-e9e3-4172-91f2-4e23b6ca9473,fd31f036-a749-41c2-9ea0-572bf1b61c43,fd626aba-da51-4795-bf0e-2b313c347166,fd980b26-32cb-4920-902f-e82efb49d916,fda698de-5726-4bc6-8185-a1f7e20ab31d,fdf8da68-4553-40bf-beda-4546d949b63f,fe0e6cfb-e8d5-45d1-88a8-3db2c63eda58,fe424243-bf0a-4962-a6e8-56d103a829ce,fea0c6f9-df24-4d2c-8df3-01208446e651,ff008209-38b3-4fc5-a6a7-3afe9778c915,ff173648-e693-4128-88dd-29448332ee95,ff43a38f-d7e7-4ec6-8400-c30f5e8ba5b9,ff50f462-493f-4fd0-ba29-f21e94c1ca7d,ff602454-7819-484c-a613-8f31f4d8f6ed,ffdde2fd-72ef-41cd-be6f-7afac18bfef3}'::uuid[]) AND v.id = t.id AND v.yea_count = t.old_yea AND v.nay_count = t.old_nay;

DO $$
DECLARE v_f int; v_t int;
BEGIN
  v_f := 0;
  SELECT count(*) INTO v_t FROM essentials.legislative_votes v JOIN ca_0731_tally t ON t.id = v.id
   WHERE v.id = ANY('{00a11ff1-eb0f-432e-bb09-ae42e327ba6f,01555c0c-77c2-437f-a9db-c8924f0d261d,03414b74-8872-412f-8791-65eedb8e1323,0359c256-cf3f-41d7-8f9b-bea84f81a98f,039a572c-103f-4fa0-9de7-00fa5305562a,04f2819d-1f74-4f79-926b-a95499e8845a,05343472-1964-4a93-8450-19e81d6873c1,054aa380-fe81-4f86-a13f-61f5a62809aa,05bde4e6-fe78-4aea-a30d-52bd48f52d03,06ad64c5-51c6-46bd-8508-b444addeaa65,072ff412-1a5e-4eea-b6fb-30af600dcf54,076a5e2e-3593-4b16-ae67-dffa33012aee,07f98c75-5dd1-4ab7-975f-62fe52b10ce2,08578197-2ba4-4553-8918-456646e78166,086d0100-6135-41cb-9400-730f4e07e30f,08919af9-c181-4afd-b42e-63ae8d3443f9,08be83f9-b76d-4d59-b846-1b9836c818ae,09c33196-43b9-4b07-adcc-33b41964860b,0a5662f3-28d3-4740-90bf-ad1a92356e61,0a678b60-d747-4d71-8842-7f15f295a7fc,0a67b502-4485-4028-8b52-f6d74284868b,0b5c80ba-2c2f-4d66-ad1b-b06ae17ae7bf,0b86d6f2-5d26-439c-a601-3d0064d3579e,0bcd25a3-65e0-4d1f-9316-1861baa60a6c,0be36c80-2055-4ec9-873e-54a7dd1f87ff,0c106232-bc7b-4ac1-a120-eddfa17bda8c,0c716d04-cc47-4a5f-a70d-66394d31defa,0c8e304b-cbee-4ee3-9cc3-9ed72fdc719a,0cc3037a-614a-4e70-8bb7-a39f255f3492,0cf8d6a6-5952-41ad-a698-2baf1e35380d,0d76b7f2-7471-40c1-a46a-26d76aa2edde,0e542c15-8881-4b24-bfd0-6c33b03f42a3,0ed9c79e-283c-4a22-b495-c82f1da1162d,0eecfc95-5b77-4b7d-8629-9edfa64b3c7b,0ef4251e-cbf8-4356-9326-3e5c367143fc,0f61d2d7-64ef-4f27-bd8b-44955cc42720,0f658512-0e4b-4f27-bc0f-9bed6ac5f575,0f8d5c6a-48c7-4e80-99ed-6830aa6522c9,0fc4cde1-8018-4b86-8157-6d2f1137ac60,105fa112-49fb-46f3-b284-6b2eb8bdb163,11066420-326c-4c18-817d-d0f276d726d0,128216e1-253f-4b07-a72f-1f278ddc66e6,13568cc2-3880-4758-b0ec-d0fda810c81a,139bb69c-fbf1-4453-bf6c-aac39d84337b,13d0466b-9cbf-45f0-a507-eadaa591bfdb,142fd3a5-93f0-46bd-8eb3-b3b37e531b28,14d49a66-f615-4139-884c-f267c1a28769,1560ad4f-42c9-4b92-837a-db12e38a2961,16585a79-990a-4044-b358-11355c1bf84c,16635051-fcbe-4093-ad90-fc4e7d469772,1702e0b9-3178-4e19-bfd3-e412f99360e3,17262379-9582-466d-b598-0e2b9fe0f5bd,176dea1d-97da-468b-ae99-b9e7ef0246e6,17bddf7a-3c46-414c-86d2-44a622ef948e,184a833b-d50a-4aee-8f62-8617f525037c,18664c21-1dec-456b-9ce9-4737b2bcc73c,190e19f0-6243-498a-a892-b0488b8e311d,19360f29-5adf-4c93-a9bc-c7cc7a85f988,1945fd2b-d66c-4799-868b-9d203a9e5c1f,1a227f3f-bf4f-4655-86df-fa9f9370adeb,1a79311e-be3a-4a17-8db9-553ec418e371,1ab5a76a-3fed-4feb-a20e-b3b704461164,1b3f4c20-25dc-4a71-b00a-caeacfa4be5c,1ba4f2f2-1e2e-45fe-8c0a-d1f78b57c431,1bdf25cf-9395-4bde-913a-f2ff50c37b8c,1d76aa73-014c-4813-8511-9886e1ccdd61,1eb50e80-f760-4df4-b43e-e1fee66e4307,1fb14e0b-f7c7-41cf-a843-407e52487332,1fb2f75c-f3d7-4984-9a57-df0f7c1a8821,1fb96cfd-d760-4c13-866e-0d7296aacfe7,202e7ffe-2490-40af-9109-89ede52a754d,203e704a-0795-44b1-92b2-c5fbb616edc5,204a80bf-52ce-49bd-ac45-8752458ad86b,21700dc6-a551-4e66-ad52-e0430c1d3099,23659693-20a2-4e9d-a762-0cbf5a290163,23f73146-4b98-49e5-9ef5-c21ab32eeb26,2476ba01-f8f2-452e-b407-b73c8bff3241,24cd06cc-c626-49a4-baff-eaa41279db97,24ceee6a-6775-4fbe-aef4-f07ed5468de0,24fdff51-9682-45d3-b2e9-5bafca48d373,25d7e599-4d48-4a0a-b7f5-df79cd8a3d83,2649586e-5b27-4608-87bc-b4b846600962,26d57572-689f-49b4-b00a-553b7d4984da,27afacfc-e937-4cd0-8877-ae0d2076a619,27d41ebb-f36e-44e0-88a8-970a0cf208ab,28055439-e537-4d09-b0c1-b2fd158e4bdd,282669ed-ac0a-4709-9bc5-6ac397e9ca7d,28267dc0-2b3e-4931-9416-569a58bace32,28ca4aea-7a36-433c-9832-0868fdff384c,296f32e8-b8d8-4e36-a817-a8bc1b318d0c,298cbeee-ac75-4535-b38a-5d200ffe2743,2a00641a-17e7-437a-90fe-3740e8d1904b,2a3159a9-4ea5-406b-aeae-93594f05c2db,2ada6910-50d9-4b8b-a2fa-027beccce228,2b64d69a-762f-4917-8535-537857d24e3d,2c309ebc-53af-4cfa-9901-f8b7c87ff9f8,2cd72e5c-b5ba-4f02-aab2-cc3148fff4fb,2d9c2971-e017-4606-89a4-977f26678866,2dea31d4-06a0-45ea-a66a-15c42e428448,2eb638ef-2594-4ad1-a743-aa0a4b5491f9,2f469712-e7a6-44f1-9310-977a21c1de7a,2f4f321b-1f48-421a-a686-9e6f05eeb63b,2fa09ee4-6b8f-4ebb-859c-19ef32d8f59b,2fde802a-6a61-4015-a979-e26bb33dc4d9,300481cd-6253-4f19-8ea6-fae3647cefe0,3029edc4-9d75-4953-b8be-6a9abd9b7f32,30954f9e-1b5f-46c3-94c9-324df5767b58,30bdbd1f-4ad9-4b86-9cc4-6ee7dbb3f6e1,314d1db2-ad97-4889-a5f2-3aa5dfcd6ce4,31509cc9-a830-450b-86f2-3d7d1bd37cbf,318173ec-3395-4d07-8fd8-75cd6da5b06c,31b05e72-6ee0-4fcf-a917-b642f6c771b8,324b90fe-51bf-4084-99af-b4db163ca424,3310960c-a26c-4360-ab6b-cce07d1c4c02,3322e0cc-ea22-4135-b937-5f4173b5a2c3,3332e5e4-4c18-4715-af05-d9384b0399f9,33da3107-9836-41af-89fa-0ead7458fc66,34038c77-ed45-41c9-a7e2-319a08c3707d,341e330c-4fed-4c87-b990-7954f060651d,34684ab0-713b-454d-b98a-46902a5024b4,349cc89b-9f14-43d5-bdf8-2d95fc7d1703,34a592d2-d8fe-4373-8ff7-567e49e06143,34e47912-3938-4f9b-af4e-ba8fc1e1f04c,356312ea-4866-413f-9e13-dc02cc0bab38,35ad119e-dd34-4ab2-86b0-60a7dd6a0833,36fe5586-37d3-42f1-83ec-870a135e8bdb,3708ccb8-7ea7-4ae7-beae-2736bdb8026d,37763760-272f-4f43-b69d-db64f7d247ec,377d9360-8f05-4ff2-8a62-aba0925e2b66,37a28679-14b0-4cf2-b561-f944064781ab,37a870b7-f72c-4fd0-8975-2d18bff22b1f,3803ea78-5933-4614-98b0-58ab374969fb,3831d9a0-f61f-4c89-af73-3b23771ebf31,388fc851-c911-40ea-ab28-30318c5288cb,38a98b88-0bc7-45a8-91e3-09920436bcc5,39cc9747-39c9-4e88-8410-d7e2ae0a65f1,3aec1e5d-54da-4a6a-b579-3161e4a1b8e5,3bb46a0a-dae0-44ec-8c1d-f593d551572f,3c36be4a-9826-471e-b388-9f75415dbb9a,3c50b143-ba9a-4fe7-8129-5149129dc3f8,3d3c7166-4841-41d6-a815-e3b069e7d2a5,3d6a9ab9-3622-4bc3-8753-278c13bd8f8e,3edab404-c4fa-49eb-9aa1-f01a381e96fb,3f1123bf-de6e-4658-b134-183afebb4da2,3f69489b-1115-4372-9430-ca50a535e3cb,3f87d71b-ad46-4087-9532-1431e71693cf,3fbb06ee-7e9a-4257-93c1-4d0fd7b3cbe4,3fe36d91-96cc-49d4-9e5c-17e452cfaaa4,4027d1a1-a0a8-45c2-8f5b-522645e91a69,4028c357-42bb-497f-8638-2e6a57e022af,40eed0b6-51e8-418f-900b-6e8a350a7c13,41c28f58-476a-4ebc-af13-f547eebf6d87,41fef264-5276-422d-b080-3588aa5f3151,42046788-15cf-4339-a28f-d032d13d9293,420d1ced-a5a4-4313-a38d-37ccc21d848c,4251f6bc-115b-4f7d-b0ab-a012e886e045,4288c028-48cc-4627-b5ae-2ace56dccd76,42fbe2cf-9611-43b6-8a04-31de749d6605,434d0f01-96b3-465e-89da-e77f20f410cb,435ff418-a2b5-441a-8be8-8703c754abb9,4411e309-c306-46f2-964a-acdb02f05157,4465bbcc-a8cf-4f0e-938f-0837e6692298,44951f76-1cee-4299-9ea9-ca261109e3f4,4578ec77-5b6a-401d-9bc2-ef5a3d16ad55,4595bb53-0a17-45bd-8b1a-1adbe243a419,4714ba66-ad6a-4e78-9104-7eea5c52e7f3,47df1b71-f4e7-4bb8-9f6c-babe3e8faccc,492823bc-235c-4d24-a57b-d3db2fa74ac2,49443056-c59e-4973-b07a-e6410f56d3f8,4979984d-d79f-4fb6-88e3-10a6919703e8,4a3493b9-2e1f-4ec4-848a-375cee845df1,4ab44c5c-e638-40db-bc9a-c981f481ab15,4b1a6e93-4fa4-419b-bc8a-1786326ab4a9,4bb093f4-5a61-4769-9504-baebf6f61f2f,4cd68c08-e4d0-4c2c-a16b-0fcf07f57902,4d71776f-f5f8-47c3-a5d5-4f0a40fcf09b,4da012d3-1955-4304-b485-d05924f02c21,4db21e78-4562-4306-8bf8-9adb52c2051d,4dccac14-eef1-4f2c-b3ee-31d7c04913d8,4dcf39b5-ba68-42ee-af86-512ad2dc7148,4dd45650-0536-4cbf-8736-afeebca90235,4e2735db-f38c-4a98-bf64-b71b9676423f,4e865002-f852-4f6f-93b9-6627e7673975,4eaab493-a5c2-4a5e-a186-22f87ea60890,4ec57195-ece2-4679-af49-8f594ec03eb4,4f11c5f5-9803-4370-b0f2-b181f13092bf,4f69d1fb-25a7-4dfe-8356-95f928ae8eab,4f7813ba-5afd-4867-8ce3-d65a7976f549,4ff65062-112a-426c-8d57-83577c88cabb,50deb0a6-f85a-4b64-9925-07e2f84caa42,50dfa21a-802f-4fb5-beb6-5d70055ea553,511ccf8f-0a8a-4e86-bd01-32063bdafc7a,5142b8df-0fc3-458f-b708-b9b5c3aafee5,517946b3-9ec7-4468-9d48-eb0c24601fc3,529784ab-e7c8-4085-9597-3b2fe0fc80c3,52b174e8-a31f-4f24-b449-28e61c8d0b7b,52bc7e35-a26d-4348-8030-624a3ba3f2e4,52f8aebe-2836-46f9-996a-1680089b9611,545d26b7-3355-465c-948c-239769c877f7,55c7ac9f-bbc3-496a-889e-284b07c0cfcd,568ccec2-ca86-4cf7-a03f-b21bd0782b4c,56ae3c15-481e-4cd2-b9d0-880678cf73f6,56eb9c35-16b5-46d0-abdb-d1ce45e8ecc7,575c3b6f-00ef-4763-a284-4bdd53a1c703,57e797ba-febe-47e4-a6ab-1e3fa8063290,5865a967-4eb4-448c-9c07-73a4ac2b3e65,59f6c76f-e730-4cbe-82fb-924148620b3d,5a00b851-d9d6-4b46-a34f-bf2f1ae52824,5a215029-f3cc-4001-afbb-25f8a8676851,5a4ddc48-1dd1-4182-a6e5-b889cd2b8bb1,5ac64939-6b10-4d42-ac6e-b5234093e2e4,5b120a0e-c5e2-4ffa-8f2e-9ce17fe8f91b,5bbb28f6-90ba-4604-8d74-aefe4bc70927,5d3e7364-a0e7-438e-a747-c305b617a3b1,5d925c03-4047-4189-8e6e-898a0d27440f,5da855a3-9fa1-4ece-bcbc-b1bf025abbac,5daeb9a5-90d5-4fdf-a615-3ace62e9a013,5dbfe126-54ac-4a14-ab53-cf2c392ee861,5e2b65a8-2a1c-485f-ac78-ae32b5bc0405,5e774607-ae82-408e-ab97-0875e411199a,5e963721-0f91-4dd6-933c-9118ea2fd1db,5ebb57e2-5337-48cd-b7de-f79fd55b0205,5ed945d0-bf84-46f2-955c-752460033e87,5f6f4150-badb-4b77-9ba3-cbc0ca60b370,5fbb75ae-955d-440c-a3a9-20fc80695c2b,5fc43bf3-3c3c-4d36-8153-25c52f16ffa0,615409b9-deda-49f5-b66a-986bff9c11a4,61915662-c41d-45f3-88c9-f56df3aab4cf,61e0777d-5d73-44a1-976b-c3c2e6698a3e,6223cf56-e1ca-4d88-abfa-32d37d9424b6,62aaf357-a101-4b06-8a57-2448dc714e37,62ad5084-2446-406f-95d0-9178a73d6112,6320915d-d625-4806-9c64-e1130533f0fc,635b95e1-8d42-4aea-af76-d9e1a7faf7b1,636ef06d-1bb6-4d74-af5b-d76ec53f5816,639eda66-511c-411f-9ca8-6e8712e5c23b,648bfb7b-fd7f-4382-b3d8-0afd45db47a2,64af49fd-229b-4dd5-96f4-b2048a54cc50,64b6ed2e-d4f2-4c32-b12f-3499073f23d6,65157c66-547b-406d-bc1c-d540583f43b1,6638d6f1-7a94-4da8-9936-a527387c1aa1,6674aa09-b229-400e-a6b9-768f7668dac9,66f0f405-efcb-4ed5-979e-257899511edd,676950af-b268-48e8-9cec-bd5f32b09147,69084154-3ebb-4c98-918b-880a3e89c161,69ae69b3-7d64-4692-bb07-78248d94b472,6b36a2a3-d701-42bd-a22a-7f87805e8deb,6b3c0215-fd55-4810-8842-c825806e61bf,6b82f51b-93c3-45ce-9262-3074a836b592,6bb7d8dd-8079-4530-a4a2-d9e3e06586b6,6bd5049b-863a-4559-a8de-edb8f39a74d7,6bf1b462-255d-4b65-a837-cc9d8362c428,6bf91dbb-bc0f-4144-bbfd-e9dacd9c1df1,6c2e1f3f-6606-4d6d-8a0b-283b075f1af9,6c32fd9f-c50b-44dc-8926-80e028cb7dda,6d7ca52e-91aa-4b21-898e-a9271aeaccd1,6ee91f2f-893a-40f7-b484-3bd55e87bf8f,6f07c8a6-e76f-4746-b5e5-7a77dbb72240,6f0cc4fc-68be-4603-9d05-c388908b7824,6f80bcda-3c1e-4300-9531-bd1b81b3d25f,6f9e6ddb-02f8-427c-97de-bb46ae882e65,6fe9edc1-0624-4200-b831-01935bfee4ff,7045af6f-8994-464a-8116-b838b61b0844,712e90bd-b122-43e2-b316-fa7c102f17ad,7147ac1e-c47b-4652-a213-2195e1ba5751,72399a4a-9427-4d46-9e11-184b4b6b17c0,7251ec11-e414-422e-a8dc-6a21a98041ae,727470af-4e4f-49b2-b8ba-47d8af1bc8a6,72acc417-8d14-4ef3-8c5d-72e508a6774f,72c10bc6-3931-4d62-9fdf-dcf106981b51,73728450-1351-4d76-9fba-acc805523ae8,7372dc18-e0d4-452b-8b47-499993cfc2c4,73f4a999-2315-49fb-9e39-0b2f84d1749c,7426d439-a188-4878-aa11-41b4d4d5244d,746a8061-f8d5-4bb3-93ef-83d9e1c496a6,747ded35-f48f-4013-9947-e93046a84931,755527b2-ac10-4e60-8e7d-9bf9d00cf01d,75bec232-02ef-4b89-b50e-2e54dbf13bdd,75fb5f4a-ffff-4bf9-b71d-63b3b76933e3,760270a6-4179-4385-a4d5-15ffbf28d539,7634a38f-4542-41e7-bb5c-aaab44ca89d3,763dadb7-9e78-423e-a2a6-ae5a2a9efe3e,776402ad-9026-4f80-abad-67fb1625f584,7a1cc179-764f-42fa-b5c2-adacec8cb8e0,7b4e0c0a-10df-43d2-bf3e-4d6e8bdc3feb,7b8be4cc-ff42-4fb6-b7c2-d6233f7c5d9c,7c2d7954-53d5-4546-8e6d-83a13def436a,7c6d4afc-6f91-4dee-a739-3027c880d602,7c9148ee-a4fc-45c0-a52b-8162329dd29d,7ca8f187-5d85-424b-825d-9a3f233d2092,7ccec2ba-e081-47e1-bc50-d95ac2edc263,7d99c136-da49-4df0-bf29-24c7b77bb0bb,7de1abd9-5db4-4c05-98cc-d609e51b94cf,7e0440d4-0622-4721-9e3c-11c5df6ee0fc,7e98c322-1853-4166-b1a7-786734a3d432,7fc861cc-2b97-4aed-8f22-d53d9edc2e32,7ff119bc-2998-4809-b2e5-bf531466b9df,803645b4-d908-4eaa-84bb-6a8246b0a18c,814f879b-3093-4464-91eb-07f81c90e3b0,81aa82dc-12e6-48a0-bb6c-820c11ef7efa,81e63681-4deb-49a5-b178-6d850f41fa41,81fc0aa6-26f2-472f-bc86-195809babea8,83516e31-701d-409b-9fe6-2a69a6c64cbf,83e114bf-ad6d-4242-9c95-176a3ae9a138,8682d93d-4b4e-4c75-a25a-370dd1310d18,86c78aef-15d2-43ba-a3a4-cd24977b7244,86cbe0c7-d531-4733-b955-a74cb89a52ee,874e5fcc-f336-41a6-82f3-581ada4be6c1,87809777-1c17-47aa-9d0e-8e91708e918f,87a4dd84-41fc-476d-b17f-f4a7d95d2d55,87e1d343-2ed4-476e-bbef-96e7faee1d88,8963e135-a67c-49f8-9c96-70f7df8acdd9,8a12e490-efcb-42ba-91aa-19121267e03b,8af0c984-d3ba-4a95-98f5-396febef2d95,8c9f7857-e5db-4908-83de-8d7f50de754d,8dade6f7-260e-4707-868d-da0bf1d6ef5e,8e7e1dbd-02c9-4318-a054-2b4744f50401,8e84f432-96a2-4f1c-b31f-616cfa47f301,8f28f058-5511-4e1e-85a2-2bc5322162dc,907d8b21-3db3-48b5-b745-b3dd57d16341,90fc3de1-c339-43b9-8671-e1c3c8d97881,91121937-a6b9-4d3b-b595-edb4654cfc22,9158f7df-43c7-47bf-a786-42b3f79a3d3c,91dd1485-d194-49ef-ab82-25fa548743e9,922ab828-5d9d-4eed-a523-2760f7dcc4fc,9238d72d-e4b8-4e04-833c-940dedbb30a6,9314f634-b3c7-4a0c-bdd2-52dea1afd32d,938c8ee7-7dbd-49c9-ab49-8b8dca7b9bd6,942ce14b-fcdb-4fc4-802b-de05ba07980d,94d18866-98a3-4597-8249-f8389afa2108,94ffc55d-b357-4197-8e13-668eda1c74e7,951a2146-f055-4f68-89d7-93b1d5ab87cc,957f0cad-d358-42ed-b505-58165ec4e00a,9598ec72-e61b-40dc-b08b-9d4d75f9c96b,95dafd2d-ae83-415a-9c53-6a9036393588,95fe0e1f-a02d-48e6-a2d4-3f1cbfa88edd,96f44abf-a6f5-4fe5-8d1d-bf2e5a4c8bc2,971ec205-2d79-445a-b839-db833f81a41f,977e1593-79d1-496a-bf14-e2df838aacb0,98011c1d-0908-46cc-9367-87e4af53ec8c,982062c9-9d2a-4bbb-b505-752a740fd64c,9977b1a3-ec5a-477a-825d-bd7aa75bc6c5,9a26c05f-e37e-4746-811d-c4e63fd77a3e,9a6b99c0-176d-45c8-bc15-04a02b8724f6,9b0b5526-a22f-4e82-a002-f106e0eff56d,9bc74689-256b-4e82-b60a-495aa75583b4,9c1a6361-f374-4dd4-8de9-c4672de63b69,9d0615ef-b7cb-4a40-8204-64a48e4c18ad,9ee05e0e-53f1-456b-b7bd-c579a58b48e0,9ee08377-db96-4336-b961-b17ff2cbb801,9f36b4a6-ec9b-4b41-83d0-ab74a104fd6e,9faeec33-8a37-4ac2-907e-acdd47791021,9fe02a8e-5963-4f0e-9c5e-fd8b68cd5aae,a00408c8-d0c5-42b2-9b08-ca00abe22872,a0061181-f008-4c3c-b892-d528a500a1d5,a03f3a7e-62c1-4772-9426-a8603f3e4cc1,a09a0420-872f-4fb6-8eed-2b9fe986754d,a194e063-bbca-4c64-b184-71edeeb2f88c,a1de0c6d-53b9-4349-ae7a-c726568442d6,a20b0c24-0104-4031-88e6-5c8365ba745a,a2bb7b49-e015-4316-8256-04de5c3808b6,a326cdff-1660-46f7-85fa-1ed4dcd8871d,a366d19a-6888-47a3-9271-a7d476bdbdd2,a36b645a-ade9-4d04-8205-fd5e15f3bc0f,a36ded95-ac19-4d2e-8d9f-e4430fd7e15b,a43eccb0-25d3-4af2-a9f4-f1435d164da3,a4820497-8ad4-4fb3-a2f7-b302b358cacc,a4a5f838-593d-4d4e-a952-ca7e6804abb1,a5360d36-85c0-4b6d-b343-a5294ea1391f,a53e81d3-5041-451d-8f09-29d23dae5e37,a633e361-6477-42ff-871e-90044d99f662,a6cb52ca-aeed-4162-bbf7-f601fa0629e2,a73a3af6-0f65-4e72-8d05-2a50d17530ae,a75d451b-932d-46b1-a09c-4e953549abd9,a77d306a-1ecd-4ce3-ae88-1c77d6f8dc9b,a84f95cc-e786-479c-bd52-b197da31f4df,a91b80c1-5c9e-4775-aafe-5d79f01e83ec,a9307901-efc2-4118-8b84-a89b3acbf40f,a934fd27-c2d7-4d17-9469-44ff474ebf93,a95c5d03-0c01-4e82-bfbb-571980b29a14,a9dad7ba-c0a4-4098-ad9f-e9500986fab2,a9ddd8c4-7ee5-4114-b0ca-f8fe5716ee6d,a9e9ee84-c3df-450b-b539-e5f595e41b34,aa05db5c-c70a-4f33-ae6f-c17f916c6e88,aa8103a4-3d44-4ade-a904-0dedf14d0f48,aa81f507-1772-4eb4-80f3-5937969550c9,aa9ab5b7-39ff-4fb9-9ade-5008422f924a,abf5fbe5-b5fd-4989-94f9-9047cee1c9a1,ac110e93-332b-4d66-8b03-8bb240107325,ac2bf158-5e65-45ea-be09-89feefa82101,ace1c95c-03b0-4866-bbe0-5528cfd071e4,ad5949b3-0b82-4b69-b448-9dd5b1e917cf,ad6573c3-471e-4a57-a839-d393b43fd75c,adb439ea-9edd-430e-9775-0f6037e94193,adbe0605-fb89-4b8e-84b1-69dcfdc50585,ade7046b-58c6-472b-adef-89f9df9c138c,ae14d072-0858-4ceb-9cf6-d452cd1b561d,ae97da2c-7298-48d6-a85d-40c7195a537d,af464357-a774-4ed0-974c-9bd34f254588,af4bc4c8-c519-43b5-9540-77debd5cc6ad,af8dfd0e-28d7-4efe-aafa-0538a85d675f,b003f154-ce70-4677-9612-d973ad48482f,b03731e0-6d5c-4eb7-ba35-ca5e9dce92c3,b04ea65e-c22c-44cf-8972-ff87a0fe5234,b2ef5e7e-9f82-4022-9285-539aa008cea4,b2fb8204-8ca4-4929-a516-6cecfaf3c72a,b3a9483f-4f79-41a9-8619-ec3fd906a8e2,b3bf68d8-fbf7-468f-8ca2-84f75c24ef4d,b44f5032-a2a4-4316-97f9-8c5ebfee8f23,b4a0eccb-433d-4bb8-96f3-ad86cdbc0bec,b51137c5-b762-42c0-9757-3cabc87a9dfb,b52c9141-8735-4a9b-ad6d-78f7bf09b639,b55fe8d1-2e30-420d-b769-8b503a9e67e3,b587e07b-687f-44de-b879-1c76e4272530,b75f35d4-4d19-4589-8c1f-2a800275136c,b76201d1-a9bf-4c2f-a7c4-5752c0921577,b7714df6-71cd-4213-be3a-b054b91a2673,b7867b89-88dd-4e52-b269-9e3c44a2d59e,b843840f-ce6c-4919-9d42-1dcca65409b5,b8a9e3d2-628c-42e2-b90d-724478391aa9,b8bc891b-a9e4-4efe-9443-999f1db66306,b92398f0-6a99-432f-b51b-7b384470b621,ba221a56-a792-4370-9f91-d968ac7c37bd,bae0bbf4-5492-413b-bc3b-67dd101785f5,bafc5c00-c898-48cc-b178-622178860a59,bb215fd0-b841-4efd-a75d-2051f9654095,bbc4d9f3-3a76-42ab-a637-b935229f7ff5,bc3e5533-9bac-41b7-a0be-7d787f44c7bd,bca53aef-85e7-4f60-a42c-ac9af85ccb21,bd359809-969f-4a67-ae69-c2046cc60e22,bd63f4a8-7dba-4a6a-91ef-9ba1f3070d1a,bd8c4695-0e30-4c7a-80f5-ab86008e64c4,bd9d335d-fbd1-42dd-8e21-08de26f8a91c,bdd2ceaf-263f-45db-93c1-6ab23edfe5d4,bdff36c0-2f03-43ee-904a-8bf2fb8ed13d,be0ae686-8a24-4ad0-8434-3c80e4ca106a,be258901-53f4-4981-bc5c-4bf155491622,be4c2599-889c-4b01-9617-4fd9be09b034,befd539d-e9a7-45f7-90c1-52daff9e2d24,bf787407-f120-4c31-9f6e-8f00af0363de,c09b446c-1308-4981-8973-59d333338434,c10780d8-98ef-46b5-be76-1dc5481f5ae6,c1158019-94c8-4944-9d8d-cb3d72308bb8,c130d9ca-663c-4477-aa8f-6e7575ae2b91,c2dcbace-fdce-4105-b9be-cc01f48c44b8,c381561f-96f6-4852-ac67-c4dd81e593a7,c3bca12a-f538-43c7-8e4a-a7551c12970e,c42c5cc5-c841-401a-9e40-43bfb5909f15,c4881239-41ea-4ffd-b649-cc433968c3c3,c4b01200-2f85-4cdf-95fa-abaeb2194f96,c4bbdc3f-bac8-4c69-b8db-d2903a047075,c4c3d13a-9962-44fe-b307-3c9d75614463,c539931e-e1a9-4948-b0a1-2da42bc2eb23,c542a4cf-0291-4265-acca-634d1ac1396a,c599e32d-7eba-4d5b-a622-109732aff739,c5d39a79-e1a9-4dac-bfbe-adc820224223,c644bb4f-9baa-4c26-899c-308916c215cc,c753ffc6-44dc-4d26-afe0-e0d18d8298bb,c81b7ac4-e221-4c79-a3cc-5aa7022af944,c84afab6-0dfc-4d5d-8282-ba2cc2e2596f,c876d315-0078-4cc5-bf07-a480bd30383d,c87c8a87-f8fb-48fb-940c-32d836ac9335,c8dbb09b-533c-473c-a852-77cd6ef7f3f5,c9534a53-dfd5-4089-aae6-e4f70b7f5243,c97aab99-9cb4-494f-abbc-73c2c826a76d,c98eca72-f874-444f-9f0d-31d8b8b75e7c,c9b84a32-b3e8-4aa6-b372-57fce0375af3,ca2e7ea0-582d-4ec8-8fb4-dcbfa8e0cb08,ca6296d2-882d-435b-bde2-cd2b050c2490,cb646ba1-0665-4c62-b33b-84c4a0564d49,cba6d2d8-cdea-4eea-b6ac-d6b2accc8c8a,cbbad944-0f66-441c-a25f-20a6a17457a2,cbc5547d-7e91-4f18-9032-a18211f935ea,cc2a6a5c-3c26-4b02-8a34-da0a6c366c05,cc2f7e17-63aa-4f2f-a658-20a86e627c79,cc40e3c5-17db-4e4c-8bca-6a936eebfc31,ccd543ba-79c0-4c2b-994b-3a298c3e4b27,cd04989a-1b52-4628-9d67-55a82480320a,cde75d4b-5bda-4c86-8270-b77203e0f17c,cdec693d-4555-4646-8bd5-b72984219de8,cfd6ab95-4127-4915-a1f0-1e5a65c855b9,d0765afa-ba8a-40b1-8e44-daff68b2a136,d0a153c4-06ff-45ca-aeb2-ab174628b6ff,d0f32d08-f6c3-4a77-aa38-9bed2da8fbfb,d153b2e3-ef42-4585-8d99-c08d72144389,d197f6c0-3009-4b99-985b-c0655fb1499b,d1e9adfb-ae2e-483d-be46-647327df7883,d211582c-11ad-44ec-9b62-f5ec73bb61e2,d42500b5-89e6-4fd8-a76f-4115b5742513,d4689414-aec7-4d9b-88ea-6a79daa88bb6,d46a3b88-0df0-413b-bb2d-171b2763eef5,d4b05d09-f68e-40d8-ae3f-943111418ffb,d559f13b-269a-4178-94a3-184b9383e5f2,d56ab8e1-4deb-42c4-ab2e-59f9031b6161,d593e933-dc39-4655-8b1c-b4693700e64f,d60abd68-aff4-4288-8a8a-920e9b4c549a,d6b9a8d5-0434-4595-8dfd-ec5b60f84526,d6e817e0-c704-434a-9055-5f7b900b0d9a,d83893cc-94ce-46ab-b6d0-9694457139d7,d8972ea1-3d5a-462a-b7d9-111f3a2ace74,d8e1a272-03e4-48fe-aa6e-e9d00e63cda7,d8ebff4b-2466-4bf6-8fa2-b3024fa7640f,d97492d3-c5cd-486d-931b-e83ff264f5eb,d9a95676-ff0f-4102-94b9-bf91d5bc41f1,d9bd6213-9b3e-4d24-962d-a9d104e72557,d9e51695-805c-48b2-8a43-0c5036d68e10,d9f7fa39-d77e-4c97-ae61-67573b99182c,daade695-9d9a-4ec6-99f0-4af73e5c1955,dab47f19-8d22-40ae-9aef-0e187e0dc75d,dbcf008c-52c8-4976-b6db-7b9f07ff2dd4,dcc34359-8f94-47f9-a626-c81c846ccede,dcc83f0f-b872-4784-a0fd-13fdf8cf069d,dd3e9168-8fca-45a0-8f49-1805046f12a8,de0a2731-37c9-4a34-8077-5dabc6dd0f1d,de38ff92-a525-4a1f-82e6-63ccd7ffb1da,df523372-6ffa-43bc-a5a9-01b5fc2a807f,dfdeeb2b-80d1-430b-b962-ee4bed708b05,dfe44945-a6b1-4207-bf15-f8b7366952ab,e01efe6a-fdff-4879-ac08-926a3ef19896,e077d5c9-a917-4c2d-a4fe-2bdadd1802c5,e0e6bad1-4021-431e-9e14-fe534694b251,e13b8747-4a1a-462e-891b-aea97936092a,e199164b-c29e-4c16-8682-8a9e349f2436,e1f0bb52-f0c7-44c9-9df5-19eee99e2e77,e2d68def-73b8-4f25-8d33-dc79b230e3f6,e31dc01f-266c-4a8c-a346-ef63c8011ec9,e4a30759-3e0e-421b-9f99-9a25b48c4916,e5484bf8-9f8d-4a50-83e8-a242b71e5832,e848b4b8-ddd4-47ea-9f9b-bfd9f3c1fbb1,e8552d0c-28a8-4378-b22e-7748bdd0fd43,e8e4958e-3e3a-4cba-8e40-57877ac86c8d,e8fabfde-91e4-40fa-992b-3977a53fd932,e93312ea-d61e-49c2-8b33-5831c908cf14,e9f29708-755a-4608-9a54-13ed1d69f1c9,ea361ccc-cc25-4841-9b2e-17b5d65035d5,ea697a01-dd46-4c3e-8b06-3fea6fa4141c,eaf22c75-2a93-47e4-8979-5d4a5bd9c7c6,eb138daf-5cd6-4987-828d-8cddeea33ab6,ec064e6e-ee4b-47c6-a4b5-eed250581d07,ec2334a3-217f-42cf-bd44-7de11a3392da,ec3d73e9-bb0a-475b-96cc-1a7d8b54594b,ecd0356b-7046-4f9c-978b-aae4f271a8ac,ece49195-29e3-4c8f-9bd0-860567b6a621,ed2f5e50-f207-4056-9c18-cceb3ff4e45e,ee39fd70-4edd-4dfc-bbf9-6755ccaf77e8,ee3eb311-14c4-44e3-91ce-5c7a02f6139c,efbf1b2a-351b-40bc-a0f7-3d6b4ed7eb39,eff88d01-7a8c-46fc-9b8a-e2d3a61a6d55,f1c6a7b8-fb4c-4e39-9ad9-44bea8227532,f245a172-b0d0-43da-920d-9e9f018d323a,f25a4fa8-6aaf-4b03-9d8e-4304927177cf,f326850f-e48e-47e4-9017-d9bb44724f83,f39e13d7-e0ba-442b-bd44-459d810b03db,f40aa2ec-b649-4d49-b066-909499494010,f47dfc43-87e0-4583-801b-4bd548df260e,f50c14aa-0a20-40ec-a5ab-8d641430083e,f5278c91-8825-47c0-9c61-f75c790ff22c,f565b95c-0503-43fc-af39-a1171ea0464c,f5fd5745-cedf-4031-91be-e96d0db61413,f6ed2999-c0a8-4052-b88e-7c0c360607d9,f7f487fe-80e8-4d65-8da4-688c9ea72fce,f81b1e64-7ec4-4334-974a-bf8b8fed4914,f8b42b91-abdb-4659-b05f-971c45200ca9,f900ad3e-681f-4fa1-ac45-8fd2d0228d89,f9e2ae47-8fa4-432e-bdd9-779c59c7eca8,f9f4f55b-a4ea-4cd6-9d9d-c66bfa89ad23,fa8470e2-bf7d-4c83-980b-cfc0e80a5f9f,fa8ab9ff-db98-4b15-91d9-25f071f83b2a,fb049a01-2349-4726-9919-79b54338c6a2,fb3e7d5d-29fb-4d4d-be8c-6d160771fff0,fb8309c5-4c43-4cd9-bc10-4fd0f0536658,fb8900f9-d227-480f-b076-64a602d2edf2,fc17a4c2-376e-48aa-96ef-b94af070735b,fcb77d90-593b-4e57-927c-6ea6cdc1d548,fd1296ed-e9e3-4172-91f2-4e23b6ca9473,fd31f036-a749-41c2-9ea0-572bf1b61c43,fd626aba-da51-4795-bf0e-2b313c347166,fd980b26-32cb-4920-902f-e82efb49d916,fda698de-5726-4bc6-8185-a1f7e20ab31d,fdf8da68-4553-40bf-beda-4546d949b63f,fe0e6cfb-e8d5-45d1-88a8-3db2c63eda58,fe424243-bf0a-4962-a6e8-56d103a829ce,fea0c6f9-df24-4d2c-8df3-01208446e651,ff008209-38b3-4fc5-a6a7-3afe9778c915,ff173648-e693-4128-88dd-29448332ee95,ff43a38f-d7e7-4ec6-8400-c30f5e8ba5b9,ff50f462-493f-4fd0-ba29-f21e94c1ca7d,ff602454-7819-484c-a613-8f31f4d8f6ed,ffdde2fd-72ef-41cd-be6f-7afac18bfef3}'::uuid[]) AND v.yea_count = t.new_yea AND v.nay_count = t.new_nay;
  IF v_t <> 589 THEN RAISE EXCEPTION 'CA_0731 POST: % of 589 rows hold the journal''s tally', v_t; END IF;
  RAISE NOTICE 'CA_0731 OK: 0 positions and 589 tallies are the journal''s';
END $$;

COMMIT;
