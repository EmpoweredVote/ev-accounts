-- CC_0593 — 2026-11-03 US House: record the four late calls AP has made since CC_0453.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- WHAT THIS IS
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- `CC_0453` seated 427 of 435 House winners and named the eight seats it deliberately left out.
-- Measured against AP's live feed on 2026-12-04, five of those eight are now called and two
-- remain genuine runoffs. This file records FOUR of the five. The fifth is held back on purpose
-- and the reason is written down below — it is not an omission.
--
--   | seat  | winner                   | party |  votes  |   %   | AP called            | cert |
--   |-------|--------------------------|-------|---------|-------|----------------------|------|
--   | AK-AL | Nicholas J. Begich III   | GOP   | 136,402 | 47.52 | 2026-11-19 02:27:11Z | yes  |
--   | NC-10 | Pat Harrigan         (i) | GOP   | 146,589 | 49.63 | 2026-11-20 21:37:25Z | no   |
--   | NC-05 | Chuck Hubbard            | Dem   | 139,769 | 48.74 | 2026-11-22 17:44:07Z | no   |
--   | TN-04 | Victoria Broderick       | Dem   |  95,722 | 48.89 | 2026-11-24 17:12:29Z | yes  |
--
--   (i) = the seat's own incumbent, from AP `metadata[race].incumbents[]`.
--   NC-05 and TN-04 BOTH UNSEAT A SITTING MEMBER (Virginia Foxx; Scott DesJarlais).
--
-- 14 rows change: 4 winners and 10 losers, which is every candidate on all four ballots.
-- 🔴 IT SEATS NOBODY. This file writes only `essentials.race_candidates` result columns.
-- `office_terms` is untouched; seating at 2027-01-03 is `CC_0594`, a separate act.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴🔴 THIS FILE OVERWRITES VALUES, AND HERE ARE THE OLD ONES
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- Unlike `CC_0454`, which could gate on `result IS NULL`, eight of these fourteen rows already
-- carry a result — `advanced`, written by the PRIMARY-stage passes (`CA_0273` for Alaska,
-- `CA_0266` for Tennessee). `advanced` means "is on the November ballot"; it is not a general
-- election result, and the general result supersedes it. That is the established convention:
-- every one of the 426 House rows already recorded carries a general-election citation in
-- `result_source` and no trace of its primary one.
--
--   old `result` values, measured on production 2026-12-04:  advanced × 8,  NULL × 6
--
-- 🔴 `result_source` IS OVERWRITTEN TOO, AND THERE IS NO HISTORY TABLE FOR IT. The eight
--    `advanced` rows carry long primary-stage citations that this file replaces. The complete
--    pre-image of all 37 candidate rows across all five races — every column, including the
--    full old `result_source` text — is committed at
--    `backend/data/house-2026-late-calls/race-candidates-preimage-2026-12-04.json`
--    so nothing is destroyed, only superseded. P3 refuses unless each row still holds exactly
--    the old value recorded there.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴🔴 MN-01 IS NOT IN THIS FILE, AND THAT IS A DECISION
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- AP called MN-01 for Jake Johnson (Dem) at 2026-12-04 00:54:52.133Z, 163,154 to 162,837 over
-- incumbent Brad Finstad. Two things stop it being recorded today, either of which alone would:
--
--   1. 🔴 THE TWO SOURCES DISAGREE ON THE COUNT. Minnesota's own file
--      (electionresultsfiles.sos.mn.gov/20261103/ushouse.txt, read 2026-12-04, 750/750
--      precincts) says Johnson 163,065 and Finstad 162,741 — a 324-vote margin, not AP's 317 —
--      with a 391-vote write-in line AP reports as 0, and a contest total of 326,197 against
--      AP's 325,991. Every other race in this file agrees with its state's return TO THE VOTE.
--      This one does not, and the gap is of the same order as the margin.
--
--   2. 🔴 A HAND RECOUNT IS RUNNING RIGHT NOW. The State Canvassing Board certified the
--      324-vote margin on 2026-11-19; Finstad then requested a publicly funded recount, which a
--      federal race qualifies for under a 0.25% margin. All 21 counties are recounting by hand,
--      and the result goes to the State Canvassing Board on 2026-12-08 at 2 p.m., which rules on
--      every challenged ballot and has the final say.
--
-- ▶ MN-01 IS A DATED ACT FOR 2026-12-08 OR LATER, not a backlog item. Recording a 317-vote
--   winner four days before the body that can reverse it meets is how a wrong name reaches a
--   voter's screen. P8 asserts the MN rows are still untouched, so this decision cannot be
--   quietly undone by a later run of this file.
--
-- ⚠ THE TWO LOUISIANA SEATS (LA-05, LA-06) ARE NOT CALLED AND ARE NOT LATE. AP reports
--   `raceCallStatus = "Runoff"` for both: Louisiana's November contest is a nonpartisan primary,
--   so a runoff is the correct and expected outcome, not a missing result.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- SOURCES — EVERY RACE IS CHECKED AGAINST ITS OWN STATE'S RETURN, NOT AGAINST AP TWICE
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- AP's feed, read 2026-12-04:
--   https://interactives.apelections.org/election-results/data-live/2026-11-03/results/national/
--   {metadata,progress}.json
-- 🔴 A bare `curl` there returns 403; it needs a browser `User-Agent` and a `Referer`.
--
-- 🟢 ALL FOUR RACES AGREE WITH THEIR STATE'S OWN RETURN TO THE VOTE, on every candidate line,
--    and in each case the candidate lines sum exactly to the published contest total:
--
--   AK-AL  Alaska Division of Elections, statewide.js — `"certified": true`, updated
--          11/23/2026 11:58 AM. Begich 136,402 · Hill 119,899 · Hafner 22,734 ·
--          McDermott 7,544 · write-in 439; sum 287,018 = the stated contest total.
--
--   NC-05  North Carolina State Board of Elections precinct export,
--   NC-10  dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip (sha256 7a81f2d0…), aggregated
--          independently from 270 and 191 precinct rows. Totals 286,786 and 295,373, both equal
--          to AP's.
--
--   TN-04  Tennessee Secretary of State, 20261103ResultsbyPrecinct.xlsx aggregated independently
--          from 199 precinct rows across 11 counties, AND the state's own by-office totals PDF
--          (20261103ResultsbyOffice.pdf, dated 2026-12-01). THREE sources, all 195,790.
--
-- ⚠ THE NC CONTEST NAME IS ZERO-PADDED FOR SINGLE DIGITS AND THE STATE HOUSE IS NOT.
--   `US HOUSE OF REPRESENTATIVES DISTRICT 05` and `... DISTRICT 10`, beside a separate
--   `NC HOUSE OF REPRESENTATIVES DISTRICT 005`. A first pass matching `DISTRICT (5|10)` found
--   NC-10 and silently returned NOTHING for NC-05 — a false absence that looked like a clean
--   result. The aggregation now runs anchored controls that assert the state-house row does not
--   match and that the padded federal row does.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴🔴 ALASKA IS RANKED CHOICE AND THE FIRST-CHOICE LEADER IS NOT THE WINNER BY ITSELF
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- Begich leads on first choices with 47.52% — UNDER 50% on either denominator (47.53% counting
-- the 439 write-ins, 47.60% without). Round one therefore decides nothing, exactly the trap
-- `CC_0454` documented for the Alaska Senate race. The seat is decided by Alaska's own
-- tabulation, not by reading the top line:
--
--   RCV Detailed Report, `RCV-USRep.pdf`, "Official results", tabulated 11/23/2026 10:04:21 AM,
--   status "All Positions Filled", method IRV:
--     round 1  Begich 136,723 (47.56%) · Hill 120,229 (41.82%) · Hafner 22,893 · McDermott 7,650
--     round 2  Begich 138,784 (48.70%) · Hill 122,341 (42.93%) · Hafner 23,835
--     round 3  Begich 140,412 (51.35%) · Hill 133,044 (48.65%)
--   "Begich, Nick is elected because all other candidates have been eliminated."
--
-- ⚠ THE RCV REPORT'S ROUND-1 COLUMN IS NOT THE RAW FIRST-CHOICE COUNT, and the difference is
--   not an error in either document. Its continuing-ballot total is 287,495 against the summary
--   return's 287,018, because the tabulator is configured `Exclude unresolved write-ins = True`
--   and `Handling skip rankings = Exhausted On Two Or More Ranks Skipped`: a ballot whose first
--   mark is an unresolved write-in or a single skip advances to its next continuing choice in
--   round one. The two documents measure different things and both are right. Nothing in the
--   outcome turns on it — Begich clears 50% in round 3 either way.
--
-- 🔴 THE ALASKA RACE IS ALSO WHERE A HARDCODED ID NEARLY PUT THE WRONG NAME IN THIS FILE.
--   `20261103AK2010` is Alaska's GOVERNOR race and `20261103AK2015` is the US House race. A
--   first read of the feed took the first Alaska key it found and reported the Governor's
--   winner (Jonathan Kreiss-Tomkins, Dem) as the House winner. Printing ALL FIVE Alaska races
--   with their `officeID` caught it. ▶ Select a race by its office, never by its position.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- 🔴 NC-05 WENT TO A RECOUNT AND IS SETTLED; NC-10 COULD NOT
-- ─────────────────────────────────────────────────────────────────────────────────────────────
--
-- NC-05's margin is 330 votes of 286,786 — 0.115%, inside North Carolina's recount threshold.
-- Virginia Foxx demanded the recount, it was run, it moved the margin by a single vote, and she
-- then conceded. The 330 figure in this file is the post-recount margin and was arrived at by
-- aggregating the state's precinct export independently, not by copying a news report.
-- NC-10's margin is 2,516 of 295,373 — 0.852%, outside the threshold, so no recount was
-- available to Ashley Bell.
--
-- ⚠ BOTH NC ROWS ARE RECORDED `called`, NOT `certified`, because AP still reports
--   `isCertified = false` and `tabulationStatus = "Gathering Certified Results"` for both. A
--   finished recount and a concession are not a state canvass. AK and TN are `certified`:
--   AP says so and each state's own document says so on its face.
--
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- @incumbency-decision: no-effect — this file writes only `essentials.race_candidates` result
-- columns. It does not touch `essentials.office_terms`, `politicians.is_incumbent` or
-- `race_candidates.is_incumbent`, so no cached incumbency answer can move. No term boundary
-- crosses an election day because no term boundary is written at all.
-- ─────────────────────────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE TEMP TABLE cc0593_in (
  rc_id      uuid,
  old_result text,
  new_result text,
  certainty  text,
  who        text,
  cite       text
) ON COMMIT DROP;

INSERT INTO cc0593_in (rc_id, old_result, new_result, certainty, who, cite) VALUES
  ('606462ff-fabc-4f0c-a0df-41282ea14e2c'::uuid, 'advanced', 'won', 'certified', 'Nicholas J. Begich III',
   'Nicholas J. Begich III (AP candidateID 70724), 136,402 votes, 47.52% — WON. Alaska is RANKED CHOICE and no candidate cleared 50% on first choices, so the seat was decided by transfers: the state’s own RCV report elects him in ROUND 3 with 140,412 votes, 51.35%, over Bill Hill on 133,044 (48.65%) — "Begich, Nick is elected because all other candidates have been eliminated". Incumbent re-elected. AP race 20261103AK2015 called 2026-11-19T02:27:11.774Z, AP isCertified=true; AP feed read 2026-12-04. Cross-checked against Alaska Division of Elections certified return (elections.alaska.gov/enr/26GENR/results/statewide.js, "certified": true, updated 11/23/2026 11:58 AM) and the official RCV Detailed Report (RCV-USRep.pdf, "Official results", tabulated 11/23/2026 10:04:21 AM, "All Positions Filled"), which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 287,018. Recorded by CC_0593 (2026-12-04).'),
  ('59af767b-b85f-4f59-8d22-feaff3f2ce30'::uuid, 'advanced', 'lost', 'certified', 'Bill Hill',
   'Bill Hill (AP candidateID 177719), 119,899 votes, 41.77% — LOST. Ranked choice: led no round; eliminated in the final round with 133,044 votes (48.65%) against Begich’s 140,412. AP race 20261103AK2015 called 2026-11-19T02:27:11.774Z, AP isCertified=true; AP feed read 2026-12-04. Cross-checked against Alaska Division of Elections certified return (elections.alaska.gov/enr/26GENR/results/statewide.js, "certified": true, updated 11/23/2026 11:58 AM) and the official RCV Detailed Report (RCV-USRep.pdf, "Official results", tabulated 11/23/2026 10:04:21 AM, "All Positions Filled"), which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 287,018. Recorded by CC_0593 (2026-12-04).'),
  ('2c2f5dc6-fe33-4d77-88d7-2153e2fc014e'::uuid, 'advanced', 'lost', 'certified', 'Eric Hafner',
   'Eric Hafner (AP candidateID 167001), 22,734 votes, 7.92% — LOST. Ranked choice: eliminated after round 2 with 23,835 votes (8.36%). AP race 20261103AK2015 called 2026-11-19T02:27:11.774Z, AP isCertified=true; AP feed read 2026-12-04. Cross-checked against Alaska Division of Elections certified return (elections.alaska.gov/enr/26GENR/results/statewide.js, "certified": true, updated 11/23/2026 11:58 AM) and the official RCV Detailed Report (RCV-USRep.pdf, "Official results", tabulated 11/23/2026 10:04:21 AM, "All Positions Filled"), which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 287,018. Recorded by CC_0593 (2026-12-04).'),
  ('c6e718bb-241c-4645-8ac1-1fcfec2f5f59'::uuid, 'advanced', 'lost', 'certified', 'James C. "Jim" McDermott',
   'James C. "Jim" McDermott (AP candidateID 62643), 7,544 votes, 2.63% — LOST. Ranked choice: eliminated after round 1 with 7,650 votes (2.66%), the fewest. AP race 20261103AK2015 called 2026-11-19T02:27:11.774Z, AP isCertified=true; AP feed read 2026-12-04. Cross-checked against Alaska Division of Elections certified return (elections.alaska.gov/enr/26GENR/results/statewide.js, "certified": true, updated 11/23/2026 11:58 AM) and the official RCV Detailed Report (RCV-USRep.pdf, "Official results", tabulated 11/23/2026 10:04:21 AM, "All Positions Filled"), which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 287,018. Recorded by CC_0593 (2026-12-04).'),
  ('6bb728fd-b60f-4993-8b32-02c90c3845f7'::uuid, NULL, 'won', 'called', 'Chuck Hubbard',
   'Chuck Hubbard (AP candidateID 136990), 139,769 votes, 48.74% — WON, defeating incumbent Virginia Foxx by 330 votes of 286,786 (0.115%). That margin is inside North Carolina’s recount threshold, Foxx demanded a recount, the recount was run, it moved the margin by one vote, and Foxx then CONCEDED. AP race 20261103NC35388 called 2026-11-22T17:44:07.768Z, AP isCertified=false; AP feed read 2026-12-04. Cross-checked against North Carolina State Board of Elections precinct export (dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip, sha256 7a81f2d0..., 270 precinct rows), aggregated independently, which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 286,786. Recorded by CC_0593 (2026-12-04).'),
  ('28d456ce-1e77-436c-8e0e-5fe0e6110bcc'::uuid, NULL, 'lost', 'called', 'Virginia Foxx',
   'Virginia Foxx (AP candidateID 1877), 139,439 votes, 48.62% — LOST as the sitting incumbent, by 330 votes of 286,786 (0.115%). She demanded a recount, which was run and moved the margin by one vote, and she conceded afterwards. AP race 20261103NC35388 called 2026-11-22T17:44:07.768Z, AP isCertified=false; AP feed read 2026-12-04. Cross-checked against North Carolina State Board of Elections precinct export (dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip, sha256 7a81f2d0..., 270 precinct rows), aggregated independently, which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 286,786. Recorded by CC_0593 (2026-12-04).'),
  ('1887c44d-4044-4125-984b-f72d6a8a7045'::uuid, NULL, 'lost', 'called', 'Robert Luffman',
   'Robert Luffman (AP candidateID 175082), 7,578 votes, 2.64% — LOST. AP race 20261103NC35388 called 2026-11-22T17:44:07.768Z, AP isCertified=false; AP feed read 2026-12-04. Cross-checked against North Carolina State Board of Elections precinct export (dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip, sha256 7a81f2d0..., 270 precinct rows), aggregated independently, which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 286,786. Recorded by CC_0593 (2026-12-04).'),
  ('a5155390-4b82-4109-a3dd-76d2670716eb'::uuid, NULL, 'won', 'called', 'Pat Harrigan',
   'Pat Harrigan (AP candidateID 70312), 146,589 votes, 49.63% — WON. Incumbent re-elected, by 2,516 votes of 295,373 (0.852%) over Ashley Bell — outside North Carolina’s recount threshold, so no recount was available. AP race 20261103NC35391 called 2026-11-20T21:37:25.276Z, AP isCertified=false; AP feed read 2026-12-04. Cross-checked against North Carolina State Board of Elections precinct export (dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip, sha256 7a81f2d0..., 191 precinct rows), aggregated independently, which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 295,373. Recorded by CC_0593 (2026-12-04).'),
  ('039aaac8-57f1-46fa-8f60-5174d2aa06df'::uuid, NULL, 'lost', 'called', 'Ashley Bell',
   'Ashley Bell (AP candidateID 169338), 144,073 votes, 48.78% — LOST by 2,516 votes of 295,373 (0.852%), outside North Carolina’s recount threshold. AP race 20261103NC35391 called 2026-11-20T21:37:25.276Z, AP isCertified=false; AP feed read 2026-12-04. Cross-checked against North Carolina State Board of Elections precinct export (dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip, sha256 7a81f2d0..., 191 precinct rows), aggregated independently, which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 295,373. Recorded by CC_0593 (2026-12-04).'),
  ('122919d0-d654-4711-afb6-4bf226a162e3'::uuid, NULL, 'lost', 'called', 'Steven Feldman',
   'Steven Feldman (AP candidateID 166373), 4,711 votes, 1.59% — LOST. AP race 20261103NC35391 called 2026-11-20T21:37:25.276Z, AP isCertified=false; AP feed read 2026-12-04. Cross-checked against North Carolina State Board of Elections precinct export (dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip, sha256 7a81f2d0..., 191 precinct rows), aggregated independently, which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 295,373. Recorded by CC_0593 (2026-12-04).'),
  ('94101dd7-e569-4007-9983-0f4b2c16ed05'::uuid, 'advanced', 'won', 'certified', 'Victoria Broderick',
   'Victoria Broderick (AP candidateID 164959), 95,722 votes, 48.89% — WON, defeating incumbent Scott DesJarlais by 359 votes of 195,790 (0.183%). AP race 20261103TN43011 called 2026-11-24T17:12:29.993Z, AP isCertified=true; AP feed read 2026-12-04. Cross-checked against Tennessee Secretary of State precinct spreadsheet (20261103ResultsbyPrecinct.xlsx, 199 precinct rows) aggregated independently, and the state''s own by-office totals (20261103ResultsbyOffice.pdf, dated 2026-12-01), which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 195,790. Recorded by CC_0593 (2026-12-04).'),
  ('a58d21df-608f-4081-a820-ecd702fae695'::uuid, 'advanced', 'lost', 'certified', 'Scott DesJarlais',
   'Scott DesJarlais (AP candidateID 61091), 95,363 votes, 48.71% — LOST as the sitting incumbent, by 359 votes of 195,790 (0.183%). AP race 20261103TN43011 called 2026-11-24T17:12:29.993Z, AP isCertified=true; AP feed read 2026-12-04. Cross-checked against Tennessee Secretary of State precinct spreadsheet (20261103ResultsbyPrecinct.xlsx, 199 precinct rows) aggregated independently, and the state''s own by-office totals (20261103ResultsbyOffice.pdf, dated 2026-12-01), which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 195,790. Recorded by CC_0593 (2026-12-04).'),
  ('f849d1c5-9e18-4f25-a359-5d78f41b1930'::uuid, 'advanced', 'lost', 'certified', 'Jacob Kristopher Anders',
   'Jacob Kristopher Anders (AP candidateID 178784), 2,836 votes, 1.45% — LOST. AP race 20261103TN43011 called 2026-11-24T17:12:29.993Z, AP isCertified=true; AP feed read 2026-12-04. Cross-checked against Tennessee Secretary of State precinct spreadsheet (20261103ResultsbyPrecinct.xlsx, 199 precinct rows) aggregated independently, and the state''s own by-office totals (20261103ResultsbyOffice.pdf, dated 2026-12-01), which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 195,790. Recorded by CC_0593 (2026-12-04).'),
  ('be5e48e9-a157-49d2-84d6-1865efdb8c60'::uuid, 'advanced', 'lost', 'certified', 'Clay Faircloth',
   'Clay Faircloth (AP candidateID 70868), 1,855 votes, 0.95% — LOST. AP race 20261103TN43011 called 2026-11-24T17:12:29.993Z, AP isCertified=true; AP feed read 2026-12-04. Cross-checked against Tennessee Secretary of State precinct spreadsheet (20261103ResultsbyPrecinct.xlsx, 199 precinct rows) aggregated independently, and the state''s own by-office totals (20261103ResultsbyOffice.pdf, dated 2026-12-01), which agrees with AP TO THE VOTE on every candidate line and whose lines sum to the contest total of 195,790. Recorded by CC_0593 (2026-12-04).');

CREATE TEMP TABLE cc0593_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.race_candidates rc
          JOIN essentials.races r ON r.id = rc.race_id
          JOIN essentials.elections e ON e.id = r.election_id
          JOIN essentials.offices o ON o.id = r.office_id
          JOIN essentials.districts d ON d.id = o.district_id
         WHERE e.election_date = DATE '2026-11-03'
           AND d.district_type = 'NATIONAL_LOWER' AND rc.result = 'won')  AS house_won,
       (SELECT count(*) FROM essentials.race_candidates rc
          JOIN essentials.races r ON r.id = rc.race_id
          JOIN essentials.elections e ON e.id = r.election_id
          JOIN essentials.offices o ON o.id = r.office_id
          JOIN essentials.districts d ON d.id = o.district_id
         WHERE e.election_date = DATE '2026-11-03'
           AND d.district_type = 'NATIONAL_LOWER' AND rc.result = 'lost') AS house_lost,
       (SELECT count(*) FROM essentials.race_candidates)                  AS rows_all;

-- The MN-01 race, named once so P8 and V6 cannot drift apart.
CREATE TEMP TABLE cc0593_mn ON COMMIT DROP AS
SELECT rc.id, rc.result, rc.result_source
  FROM essentials.race_candidates rc
 WHERE rc.race_id = '5b89c8c8-e186-4e1e-a9ff-e0d920e553fa'::uuid;

DO $cc0593$
DECLARE n bigint; d text; v record;
BEGIN
  -- P1 — the selection is a literal list, so it is pinned by BOTH count and digest. A row
  -- added or removed by an edit to this file changes the digest and stops it.
  SELECT count(*) INTO n FROM cc0593_in;
  IF n <> 14 THEN
    RAISE EXCEPTION 'CC_0593 P1: % input rows, expected 14', n;
  END IF;
  SELECT md5(string_agg(rc_id::text, E'\n' ORDER BY rc_id::text)) INTO d FROM cc0593_in;
  IF d <> 'a1de26a75a86c6f4d234823a02f22215' THEN
    RAISE EXCEPTION 'CC_0593 P1: selection digest is %, expected a1de26a75a86c6f4d234823a02f22215', d;
  END IF;

  -- P2 — every pinned id exists AND still names the person this file thinks it names.
  -- 🔴 THIS IS AN EQUALITY ON full_name, NOT A SUBSTRING TEST. RESULTS.md in this file's own
  -- data directory records why: a `result_source LIKE '%' || full_name || '%'` gate PASSED a
  -- control that repointed a pin onto the defeated incumbent, because every citation also
  -- names the loser. A pin that agrees with itself proves nothing.
  SELECT count(*) INTO n FROM cc0593_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.full_name = i.who;
  IF n <> 14 THEN
    RAISE EXCEPTION 'CC_0593 P2: % of 14 pinned ids resolve to a row whose full_name matches', n;
  END IF;

  -- P3 — 🔴🔴 THE OVERWRITE GUARD, AND IT RE-READS THE TABLE. Each row must still hold exactly
  -- the old value the header records. This is also the idempotence guard: on a second run the
  -- results are 'won'/'lost', which is distinct from 'advanced'/NULL, and the file refuses.
  -- ⚠ IS DISTINCT FROM, not <>, because six of the old values are NULL and `NULL <> NULL` is
  --   NULL — a comparison that is never true and would have made this gate pass vacuously.
  SELECT count(*) INTO n FROM cc0593_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.result IS DISTINCT FROM i.old_result;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0593 P3: % row(s) no longer hold the recorded old result — read them before writing over them', n;
  END IF;

  -- P4 — belt and braces on P3: nothing here already carries a general-election result.
  SELECT count(*) INTO n FROM cc0593_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.result IN ('won','lost');
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0593 P4: % row(s) already carry a general-election result', n;
  END IF;

  -- P5 — the 14 rows are exactly four races, one winner each.
  SELECT count(DISTINCT rc.race_id) INTO n FROM cc0593_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id;
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0593 P5: the selection spans % races, expected 4', n;
  END IF;
  SELECT count(*) INTO n FROM cc0593_in WHERE new_result = 'won';
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0593 P5: % winners, expected 4 (one per race)', n;
  END IF;
  FOR v IN SELECT rc.race_id AS rid, count(*) FILTER (WHERE i.new_result = 'won') AS w
             FROM cc0593_in i JOIN essentials.race_candidates rc ON rc.id = i.rc_id
            GROUP BY rc.race_id LOOP
    IF v.w <> 1 THEN
      RAISE EXCEPTION 'CC_0593 P5: race % has % winners in this file, expected 1', v.rid, v.w;
    END IF;
  END LOOP;

  -- P6 — 🔴🔴 NO BALLOT CANDIDATE IS LEFT BEHIND. Without this, dropping a loser by accident
  -- would record a race as resolved while one of its candidates kept a stale primary-stage
  -- `advanced` for ever, and every other count in this file would still add up.
  --
  -- ⚠ "EVERY ROW IN THESE RACES IS IN THIS FILE" IS THE WRONG TEST, AND THE DRY RUN PROVED IT:
  --   it failed with 18 rows outside the file. A race row here is the WHOLE FIELD, not the
  --   November ballot. Alaska ran a 15-candidate open primary and sends four to the ranked
  --   general; Tennessee's District 4 holds 11 rows and four were on the November ballot. The
  --   other 18 carry `not_nominated` — never reached the general — which is finished work and
  --   must not be overwritten with `lost`. Being beaten in a primary is not losing the general.
  --
  -- ▶ So the real invariant: every row in these four races is EITHER in this file OR explicitly
  --   `not_nominated`. A ballot candidate dropped from this file would carry `advanced` or
  --   NULL, which satisfies neither branch, and this still stops.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT DISTINCT rc2.race_id FROM cc0593_in i
                          JOIN essentials.race_candidates rc2 ON rc2.id = i.rc_id)
     AND rc.id NOT IN (SELECT rc_id FROM cc0593_in)
     AND rc.result IS DISTINCT FROM 'not_nominated';
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0593 P6: % candidate row(s) in these four races are neither in this file nor not_nominated — a November ballot line is missing from this file', n;
  END IF;

  -- P6b — and the excluded set is pinned, so a candidate row ADDED to one of these races after
  -- this file was written stops it instead of being silently ignored by P6's branch.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT DISTINCT rc2.race_id FROM cc0593_in i
                          JOIN essentials.race_candidates rc2 ON rc2.id = i.rc_id)
     AND rc.id NOT IN (SELECT rc_id FROM cc0593_in);
  IF n <> 18 THEN
    RAISE EXCEPTION 'CC_0593 P6b: % primary-stage rows sit outside this file in these four races, expected 18 (11 Alaska, 7 Tennessee)', n;
  END IF;

  -- P7 — the four races are 2026-11-03 US House seats and nothing else.
  SELECT count(DISTINCT rc.race_id) INTO n
    FROM cc0593_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id
    JOIN essentials.races r ON r.id = rc.race_id
    JOIN essentials.elections e ON e.id = r.election_id
    JOIN essentials.offices o ON o.id = r.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE e.election_date = DATE '2026-11-03' AND d.district_type = 'NATIONAL_LOWER';
  IF n <> 4 THEN
    RAISE EXCEPTION 'CC_0593 P7: only % of the 4 races are 2026-11-03 NATIONAL_LOWER seats', n;
  END IF;

  -- P8 — 🔴 MN-01 IS UNTOUCHED AND MUST STAY SO. If somebody has recorded it since this file
  -- was written, the decision in the header is stale and the file stops so a human re-reads it.
  SELECT count(*) INTO n FROM cc0593_mn WHERE result IN ('won','lost');
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0593 P8: MN-01 now carries % general-election result row(s) — this file assumes it is still open pending the 2026-12-08 canvassing board; re-read the header', n;
  END IF;
  SELECT count(*) INTO n FROM cc0593_mn;
  IF n <> 5 THEN
    RAISE EXCEPTION 'CC_0593 P8: MN-01 has % candidate rows, expected 5', n;
  END IF;

  RAISE NOTICE 'CC_0593 pre-flight OK — 14 rows, 4 races, 4 winners, MN-01 untouched';
END
$cc0593$;

UPDATE essentials.race_candidates rc
   SET result             = i.new_result,
       result_certainty   = i.certainty,
       result_source      = i.cite,
       result_recorded_at = now()
  FROM cc0593_in i
 WHERE rc.id = i.rc_id;

DO $cc0593v$
DECLARE n bigint; b record;
BEGIN
  SELECT * INTO b FROM cc0593_before;

  -- V1 — every row landed, with the value this file named.
  SELECT count(*) INTO n FROM cc0593_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.result = i.new_result AND rc.result_certainty = i.certainty;
  IF n <> 14 THEN
    RAISE EXCEPTION 'CC_0593 V1: % of 14 rows carry the intended result and certainty', n;
  END IF;

  -- V2 — 🔴 THE CITATION IS PINNED AT THE FRONT OF THE FIELD, NOT ANYWHERE IN IT. Each row's
  -- source must START with that row's own name, so a citation copied onto the wrong candidate
  -- fails even though the text names both people.
  SELECT count(*) INTO n FROM cc0593_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.result_source LIKE rc.full_name || '%';
  IF n <> 14 THEN
    RAISE EXCEPTION 'CC_0593 V2: % of 14 citations begin with their own candidate name', n;
  END IF;

  -- V3 — every citation names this file, so the rows are recoverable by a prefix read later.
  SELECT count(*) INTO n FROM cc0593_in i
    JOIN essentials.race_candidates rc ON rc.id = i.rc_id
   WHERE rc.result_source LIKE '%Recorded by CC_0593 (2026-12-04).';
  IF n <> 14 THEN
    RAISE EXCEPTION 'CC_0593 V3: % of 14 citations end with this file''s own marker', n;
  END IF;

  -- V4 — 🔴🔴 THE DELTA IS EXACTLY WHAT THIS FILE CLAIMS, REPO-WIDE. Four more House winners
  -- and ten more House losers, and not one row more. A count of the selection alone could not
  -- see a stray UPDATE elsewhere.
  SELECT count(*) INTO n FROM essentials.race_candidates rc
    JOIN essentials.races r ON r.id = rc.race_id
    JOIN essentials.elections e ON e.id = r.election_id
    JOIN essentials.offices o ON o.id = r.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE e.election_date = DATE '2026-11-03'
     AND d.district_type = 'NATIONAL_LOWER' AND rc.result = 'won';
  IF n <> b.house_won + 4 THEN
    RAISE EXCEPTION 'CC_0593 V4: House winners went % -> %, expected a delta of +4', b.house_won, n;
  END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates rc
    JOIN essentials.races r ON r.id = rc.race_id
    JOIN essentials.elections e ON e.id = r.election_id
    JOIN essentials.offices o ON o.id = r.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE e.election_date = DATE '2026-11-03'
     AND d.district_type = 'NATIONAL_LOWER' AND rc.result = 'lost';
  IF n <> b.house_lost + 10 THEN
    RAISE EXCEPTION 'CC_0593 V4: House losers went % -> %, expected a delta of +10', b.house_lost, n;
  END IF;

  -- V5 — this file inserts and deletes nothing.
  SELECT count(*) INTO n FROM essentials.race_candidates;
  IF n <> b.rows_all THEN
    RAISE EXCEPTION 'CC_0593 V5: race_candidates moved from % to % — this file only updates', b.rows_all, n;
  END IF;

  -- V6 — MN-01 is still exactly as it was, column for column.
  SELECT count(*) INTO n FROM cc0593_mn m
    JOIN essentials.race_candidates rc ON rc.id = m.id
   WHERE rc.result IS DISTINCT FROM m.result
      OR rc.result_source IS DISTINCT FROM m.result_source;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0593 V6: % MN-01 row(s) changed — this file must not touch that race', n;
  END IF;

  -- V7 — the 18 primary-stage rows in these same races still say `not_nominated`. They sit
  -- inside the UPDATE's own races, so this is the check that the join did not widen.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
   WHERE rc.race_id IN (SELECT DISTINCT rc2.race_id FROM cc0593_in i
                          JOIN essentials.race_candidates rc2 ON rc2.id = i.rc_id)
     AND rc.id NOT IN (SELECT rc_id FROM cc0593_in)
     AND rc.result IS DISTINCT FROM 'not_nominated';
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0593 V7: % primary-stage row(s) in these races no longer say not_nominated — the UPDATE widened', n;
  END IF;

  RAISE NOTICE 'CC_0593 OK — 4 House seats recorded (AK-AL, NC-05, NC-10, TN-04), MN-01 left for 2026-12-08';
END
$cc0593v$;

COMMIT;
