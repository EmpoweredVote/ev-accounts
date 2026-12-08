-- CA_0615_close_2026_senate_candidate_placeholder_terms_after_general.sql
--
-- Slot CA_0615 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand.
--
-- Bill-history task 83 (follow-up of task 79). The migration-196 "Candidate for U.S. Senate — <State>"
-- placeholder offices exist for compass/stance reachability only. Each holds one term from the
-- migration-1459 backfill: term_start NULL, start_precision 'unknown', term_end NULL. CA_0216 and
-- CA_0222 (2026-09-24) closed the primary losers and withdrawals. THIRTY-FOUR stayed open past the
-- 2026-11-03 general election, so every one of those candidates still reads as holding "Candidate for
-- U.S. Senate — X" today, with no end. The politician profile (getPoliticianById, "seat held before
-- seat sought") shows it as the office of anyone with no other current seat; the compass list shows
-- the same title; the FEC research queue keeps the losers; office_current_holder counts them as seated.
-- (isIncumbentSql(), address search, browse and memberIdHealth already exclude 'Candidate for%'.)
--
-- This closes the ones whose race the STATE'S OWN CERTIFIED RESULT settles, one row each, the way
-- CA_0216/CA_0222 did. Rows whose race is not shown certified, or is in a runoff or recount, stay open
-- and are listed below.
--
--   loser   term_end 2026-11-03 (election day, inclusive), how_ended 'defeated'.
--   winner  term_end 2026-11-03, how_ended NULL (office_terms_how_ended_check has no word for "the
--           candidacy succeeded"; 'unknown' would be false; the same call CA_0222 made for a
--           withdrawal), and the note names the 2027 Senate term that follows. Every winner closed here
--           has that term; the post-verify proves it.
--
-- term_start is NOT written (still NULL / 'unknown'). CA_0222 gave its rows an FEC Form 2 start; that
-- needs FEC look-ups this task did not do. Left as a follow-up: until then office_holders_as_of() for a
-- date before the candidacy still returns these placeholders (the CA_0171 shape), exactly as today.
--
-- NOT via essentials.vacate_office(): a candidacy placeholder is not a seat (CA_0216, CA_0222). The
-- offices are kept, each still holding its one (now closed) term, so offices_missing_terms does not move.
-- Nothing else is written: no office, no politician, no race_candidates, no finance_summary.
--
-- ===========================================================================================
-- ROWS, OLD VALUES AND EVIDENCE — filled in below
-- ===========================================================================================
--
-- CLOSED HERE (18). Old values of every row, read 2026-12-08: term_start NULL, start_precision 'unknown',
-- term_end NULL, how_started NULL, how_ended NULL, source beginning 'backfill from essentials.offices.politician_id
-- (ADR 0002 phase 2, migration 1459)' (some rows carry a later '| merged onto … by CA_0204' suffix). The old source text
-- is kept whole: this migration only appends ' | candidacy closed by CA_0615 …', so the old value is the text before
-- that marker. New: term_end 2026-11-03; how_ended 'defeated' for a loser, NULL for a winner. Full rows as read:
-- .planning/research/bill-history/83b/oldvalues.out (root checkout).
--
--   st  person                 outcome  term id (old values above)             2027 Senate term (winner)
--   AK  Mary Peltola           won      7602841f-78f4-44d3-b0c2-720fec9886ea   fcc436f8-b829-4fe2-8a18-030431d404f2
--   AL  Barry Moore            won      9e2f32c7-05a6-40b0-a496-f462ef4f7e61   854f7a5c-fa87-4d60-92c4-6b19901913f6
--   AR  Hallie Shoffner        lost     cde9ca13-2b7c-47e1-8423-d58508f19326   -
--   FL  Angie Nixon            lost     4285d536-22ec-4a4f-b80d-f015dbb1d417   -
--   GA  Mike Collins           lost     8fe1548f-74e9-418b-86c2-f19d94bb6d7a   -
--   IA  Ashley Hinson          lost     1ace40bb-7a47-4634-a846-347bb270bd1e   -
--   IL  Don Tracy              lost     b7845333-d68f-4e05-8843-fc8161bebc3f   -
--   IL  Juliana Stratton       won      ac3f1969-4780-4704-a4b0-60d0d642685c   40e9aaa5-8f01-458d-846e-506d6de7c200
--   LA  Jamie Davis            lost     3c7917df-d576-4052-826d-042102254c54   -
--   LA  Julia Letlow           won      acf1c6d7-8ebe-4767-bd2b-9fd0f9be8fb1   8f042e44-0f10-46b7-903f-55f188434671
--   MN  Peggy Flanagan         won      c59f237c-1db5-414a-9077-fa51b833d694   f3ba8e8e-6dbb-42e4-a8ec-7483d9a18682
--   NC  Michael Whatley        lost     1dbe5520-2957-44ec-9aa8-7636b9c3acee   -
--   NC  Roy Cooper             won      611b26ff-6f63-43c7-89ba-cd3f8e8ed50f   9ea9220c-a702-4b0a-8489-9308ddd036de
--   NE  Dan Osborn             lost     390a8ae7-413b-4d8a-ac2f-aa57f11165d7   -
--   SC  Annie Andrews          won      88aff432-f388-4e57-97b6-f939746a6b12   4d4900b0-da7b-46a6-86db-c1b13bb8bcce
--   VA  Bert Mizusawa          lost     9b1924a3-9e17-4da3-b80b-9e0ea110d499   -
--   WY  Harriet M. Hageman     won      4d5a3109-51ed-4f4f-94d6-d1e3504a935d   41cc7d22-aeff-4a52-9ab7-d4ffa2b2b247
--   WY  James Byrd             lost     9f2b085e-ae37-4a46-b161-bb04d8934e94   -
--
-- EVIDENCE (every row; read with curl from the state's own election authority, raw files and FINDINGS.md per state
-- in .planning/research/bill-history/83b/raw/<ST>/ of the root checkout; WebFetch not used for any name or count):
--
--   Mary Peltola — won the general 2026-11-03 with a first-round majority (no RCV tabulation), Peltola 144,583 / Sullivan 132,022 (AK Division of Elections, official results); the Senate term from 2027-01-03 follows.
--       certified by: AK Division of Elections 26GENR Election Summary Report "OFFICIAL RESULTS" (printed 2026-11-23); results page "Results Status: Official"
--   Barry Moore — won the general 2026-11-03, Moore 918,207 / Wess 759,018 (AL State Canvassing Board, certified 2026-11-23); the Senate term from 2027-01-03 follows.
--       certified by: AL State Canvassing Board certification of 2026 general results, 2026-11-23
--   Hallie Shoffner — lost the general 2026-11-03, Cotton 481,495 / Shoffner 377,108 (AR SOS official results, 2026-11-24).
--       certified by: AR SOS results feed (arkansas.tally-enr.com / totalresults API) U.S. Senate isOfficial true, hasRecount false, 2026-11-24
--   Angie Nixon — lost the general 2026-11-03, Moody 4,211,733 / Nixon 3,975,375 (FL Division of Elections, official results).
--       certified by: FL Division of Elections floridaelectionwatch.gov "2026 General Election ... Official Election Results" (Canvassing Commission certificate itself not fetched)
--   Mike Collins — lost the general 2026-11-03 outright (no runoff), Ossoff 2,469,059 / Collins 1,713,673 (GA SOS official results 2026-11-20); keeps his U.S. House term to 2027-01-02.
--       certified by: GA SOS results.sos.ga.gov 11032026GeneralAndSpecialElection isOfficialResults true, asOf 2026-11-20; no Senate item on the 2026-12-01 runoff
--   Ashley Hinson — lost the general 2026-11-03, Turek 688,613 / Hinson 631,276 (IA SOS official results; no recount); keeps her U.S. House term to 2027-01-02.
--       certified by: IA SOS electionresults.iowa.gov 2026 General "Official Results", 99/99 counties official, no recount (State Board of Canvassers record not fetched)
--   Don Tracy — lost the general 2026-11-03, Stratton 2,627,752 / Tracy 1,538,203 (IL SBE, certified 2026-12-04).
--       certified by: IL State Board of Elections certified the official results 2026-12-04 (press release)
--   Juliana Stratton — won the general 2026-11-03, Stratton 2,627,752 / Tracy 1,538,203 (IL SBE, certified 2026-12-04); the Senate term from 2027-01-03 follows.
--       certified by: IL State Board of Elections certified the official results 2026-12-04 (press release)
--   Jamie Davis — lost the general 2026-11-03, Letlow 746,466 / Davis 720,516 (LA SOS voterportal race 67997, official, "Defeated").
--       certified by: LA SOS voterportal ElectionDates 11/03/2026 ResultsOfficial 1; race 67997 CanHaveRunoff 0
--   Julia Letlow — won the general 2026-11-03, Letlow 746,466 / Davis 720,516 (LA SOS voterportal race 67997, official, "Elected"); the Senate term from 2027-01-03 follows.
--       certified by: LA SOS voterportal ElectionDates 11/03/2026 ResultsOfficial 1; race 67997 CanHaveRunoff 0
--   Peggy Flanagan — won the general 2026-11-03, Flanagan 1,521,835 / Tafoya 1,233,592 (MN SOS results; State Canvassing Board certificate 2026-11-19); the Senate term from 2027-01-03 follows.
--       certified by: MN State Canvassing Board Certificate, document 20263751, dated 2026-11-19
--   Michael Whatley — lost the general 2026-11-03, Cooper 2,480,649 / Whatley 1,648,867 (NC SBE state composite abstract; certified 2026-11-24).
--       certified by: NC State Board of Elections Certification of the Results of the General Election, 2026-11-24
--   Roy Cooper — won the general 2026-11-03, Cooper 2,480,649 / Whatley 1,648,867 (NC SBE, certified 2026-11-24); the Senate term from 2027-01-03 follows.
--       certified by: NC State Board of Elections Certification of the Results of the General Election, 2026-11-24
--   Dan Osborn — lost the general 2026-11-03, Ricketts 382,401 / Osborn 338,741 (NE Board of State Canvassers official report).
--       certified by: NE Board of State Canvassers Official Report, General Election November 3, 2026 (canvass book, 2026-11-30)
--   Annie Andrews — won the general 2026-11-03, Andrews 1,044,001 / Darline Graham 952,191 (SC Election Commission official results, certified 2026-11-11); the Senate term from 2027-01-03 follows.
--       certified by: SC Election Commission "Official Results" (Clarity 127300); State Board met 2026-11-11 to certify
--   Bert Mizusawa — lost the general 2026-11-03, Warner 2,251,718 / Mizusawa 1,393,864 (VA ELECT official results).
--       certified by: VA ELECT enr.elections.virginia.gov 2026 November General isOfficialResults true
--   Harriet M. Hageman — won the general 2026-11-03, Hageman 122,174 / Byrd 65,105 (WY State Canvassing Board, certified 2026-11-10); the Senate term from 2027-01-03 follows.
--       certified by: WY State Canvassing Board certified the statewide abstract as the official State Canvass, 2026-11-10
--   James Byrd — lost the general 2026-11-03, Hageman 122,174 / Byrd 65,105 (WY State Canvassing Board, certified 2026-11-10).
--       certified by: WY State Canvassing Board certified the statewide abstract as the official State Canvass, 2026-11-10
--
-- 🔴 STANDARD OF "CERTIFIED" USED: the state's own statewide result marked official or certified by the state
-- (a signed canvass, a canvass-board record, or the state results system's own official flag/header), as CA_0222
-- accepted for VA, LA, OK and FL. FL and IA rest on the state's "Official" header alone (the canvass-board document
-- itself could not be fetched); both margins are far beyond any recount trigger (FL 2.85 pts, IA 4.2 pts).
--
-- LEFT OPEN (16) — not settled by a certified state result that could be read tonight:
--   Andy Barr              c3bc0db8-68b7-45fc-9388-e1efe98aa8a6  KY: no state certification or statewide total read (elect.ky.gov posts only the primary certification; results site blocks automated fetches)
--   Charles Booker         c3f1fb7f-0cff-4e16-a784-2e7a46adaf8f  KY: no state certification or statewide total read
--   Abdul El-Sayed         8f3e1053-0132-4ebe-b679-21b2f1a6eb77  MI: Board of State Canvassers certified 2026-11-23, but no state file naming the Senate winner or totals could be read (mielections.us unreachable)
--   Mike Rogers            4084d123-1c39-4a76-9992-e14876cc9258  MI: certified, but Senate totals not read from a state source
--   Scott Colom            79b88534-b9c8-4396-9bdc-3f67c0145e96  MS: SOS results blocked; not shown certified; runoff question unsettled from a state source
--   Kurt Alme              aa654856-976a-45fa-b820-951d7186c19c  MT: only unofficial results read (updated 2026-11-20); state canvass not read (sosmt.gov blocks)
--   Alani Bankhead         c03f5d98-7b4f-4181-958e-11521e0d0531  MT: only unofficial results read
--   Seth Bodnar            72ba9ac1-50af-49fb-9023-8bcf7ebf2992  MT: only unofficial results read
--   Chris Pappas           1d3c4e98-6700-4964-922b-61f8dd878319  NH: sos.nh.gov blocks automated fetches; no state result read
--   John Sununu            13aa6dae-522b-4940-b602-b79612739beb  NH: no state result read
--   Sherrod Brown          00b4ceb9-d3f8-4ce7-905e-b8dae0c6daed  OH: Ohio SOS sites return a bot check; no state result read
--   Kevin Hern             4837fefc-aacd-4286-a2e9-7bfc9b3ab03f  OK: page headed Official Results but the vote data needs a login; totals not read
--   N'Kiyla Thomas         b12cdef4-27ae-47f5-b336-0e4cb75b5b23  OK: totals not read
--   James Talarico         f65fe8c4-689d-429c-af70-bf87e59f53e3  TX: state results site flags the 2026 general unofficial ("O":"N"); no state canvass record found
--   Ken Paxton             8d88a290-98fe-42d9-a663-2a3214da7ffc  TX: not shown certified
--   Rachel Fetty Anderson  f63e1eca-2360-4542-a116-886a3e2bc646  WV: results page "Unofficial Results", 52 of 55 counties canvassed
--
-- Winners of the closed losers' races already hold a 2027-01-03 Senate term: Cotton, Moody, Ossoff, Turek,
-- Ricketts, Warner (q2.out). Every closed winner has one (checked in the pre-flight).
--
-- Dry run: scripts/dry-run-migration.mjs, applied twice in one transaction to prove the re-run is a
-- no-op; controls in .planning/research/bill-history/83b/ (root checkout) were watched failing first.

BEGIN;

-- ---------------------------------------------------------------------------
-- Targets. Resolved by full_name + external_id + office title, and asserted against the term id read
-- on 2026-12-08 (the old values above are keyed on it). external_id is NULL for Jamie Davis and
-- Alani Bankhead, hence IS NOT DISTINCT FROM.
--   certified_by  the state record that settles the race. A row without one must never close.
--   winner_term   for a winner, the 2027 Senate term that follows; NULL for a loser.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE ca0615_close ON COMMIT DROP AS
SELECT v.person, v.st, p.id AS politician_id, t.id AS term_id, o.id AS office_id,
       v.outcome, CASE WHEN v.outcome = 'lost' THEN 'defeated' END AS how_ended,
       v.winner_term::uuid AS winner_term, v.certified_by, v.why
FROM (VALUES
  ('Mary Peltola', -400104::bigint, 'AK', '7602841f-78f4-44d3-b0c2-720fec9886ea', 'won', 'fcc436f8-b829-4fe2-8a18-030431d404f2',
   'AK Division of Elections 26GENR Election Summary Report "OFFICIAL RESULTS" (printed 2026-11-23); results page "Results Status: Official"',
   'won the general 2026-11-03 with a first-round majority (no RCV tabulation), Peltola 144,583 / Sullivan 132,022 (AK Division of Elections, official results); the Senate term from 2027-01-03 follows'),
  ('Barry Moore', -1001::bigint, 'AL', '9e2f32c7-05a6-40b0-a496-f462ef4f7e61', 'won', '854f7a5c-fa87-4d60-92c4-6b19901913f6',
   'AL State Canvassing Board certification of 2026 general results, 2026-11-23',
   'won the general 2026-11-03, Moore 918,207 / Wess 759,018 (AL State Canvassing Board, certified 2026-11-23); the Senate term from 2027-01-03 follows'),
  ('Hallie Shoffner', -400105::bigint, 'AR', 'cde9ca13-2b7c-47e1-8423-d58508f19326', 'lost', NULL,
   'AR SOS results feed (arkansas.tally-enr.com / totalresults API) U.S. Senate isOfficial true, hasRecount false, 2026-11-24',
   'lost the general 2026-11-03, Cotton 481,495 / Shoffner 377,108 (AR SOS official results, 2026-11-24)'),
  ('Angie Nixon', -400108::bigint, 'FL', '4285d536-22ec-4a4f-b80d-f015dbb1d417', 'lost', NULL,
   'FL Division of Elections floridaelectionwatch.gov "2026 General Election ... Official Election Results" (Canvassing Commission certificate itself not fetched)',
   'lost the general 2026-11-03, Moody 4,211,733 / Nixon 3,975,375 (FL Division of Elections, official results)'),
  ('Mike Collins', -13010::bigint, 'GA', '8fe1548f-74e9-418b-86c2-f19d94bb6d7a', 'lost', NULL,
   'GA SOS results.sos.ga.gov 11032026GeneralAndSpecialElection isOfficialResults true, asOf 2026-11-20; no Senate item on the 2026-12-01 runoff',
   'lost the general 2026-11-03 outright (no runoff), Ossoff 2,469,059 / Collins 1,713,673 (GA SOS official results 2026-11-20); keeps his U.S. House term to 2027-01-02'),
  ('Ashley Hinson', -19002::bigint, 'IA', '1ace40bb-7a47-4634-a846-347bb270bd1e', 'lost', NULL,
   'IA SOS electionresults.iowa.gov 2026 General "Official Results", 99/99 counties official, no recount (State Board of Canvassers record not fetched)',
   'lost the general 2026-11-03, Turek 688,613 / Hinson 631,276 (IA SOS official results; no recount); keeps her U.S. House term to 2027-01-02'),
  ('Don Tracy', -400113::bigint, 'IL', 'b7845333-d68f-4e05-8843-fc8161bebc3f', 'lost', NULL,
   'IL State Board of Elections certified the official results 2026-12-04 (press release)',
   'lost the general 2026-11-03, Stratton 2,627,752 / Tracy 1,538,203 (IL SBE, certified 2026-12-04)'),
  ('Juliana Stratton', -1700002::bigint, 'IL', 'ac3f1969-4780-4704-a4b0-60d0d642685c', 'won', '40e9aaa5-8f01-458d-846e-506d6de7c200',
   'IL State Board of Elections certified the official results 2026-12-04 (press release)',
   'won the general 2026-11-03, Stratton 2,627,752 / Tracy 1,538,203 (IL SBE, certified 2026-12-04); the Senate term from 2027-01-03 follows'),
  ('Jamie Davis', NULL::bigint, 'LA', '3c7917df-d576-4052-826d-042102254c54', 'lost', NULL,
   'LA SOS voterportal ElectionDates 11/03/2026 ResultsOfficial 1; race 67997 CanHaveRunoff 0',
   'lost the general 2026-11-03, Letlow 746,466 / Davis 720,516 (LA SOS voterportal race 67997, official, "Defeated")'),
  ('Julia Letlow', -22005::bigint, 'LA', 'acf1c6d7-8ebe-4767-bd2b-9fd0f9be8fb1', 'won', '8f042e44-0f10-46b7-903f-55f188434671',
   'LA SOS voterportal ElectionDates 11/03/2026 ResultsOfficial 1; race 67997 CanHaveRunoff 0',
   'won the general 2026-11-03, Letlow 746,466 / Davis 720,516 (LA SOS voterportal race 67997, official, "Elected"); the Senate term from 2027-01-03 follows'),
  ('Peggy Flanagan', -2700002::bigint, 'MN', 'c59f237c-1db5-414a-9077-fa51b833d694', 'won', 'f3ba8e8e-6dbb-42e4-a8ec-7483d9a18682',
   'MN State Canvassing Board Certificate, document 20263751, dated 2026-11-19',
   'won the general 2026-11-03, Flanagan 1,521,835 / Tafoya 1,233,592 (MN SOS results; State Canvassing Board certificate 2026-11-19); the Senate term from 2027-01-03 follows'),
  ('Michael Whatley', -400136::bigint, 'NC', '1dbe5520-2957-44ec-9aa8-7636b9c3acee', 'lost', NULL,
   'NC State Board of Elections Certification of the Results of the General Election, 2026-11-24',
   'lost the general 2026-11-03, Cooper 2,480,649 / Whatley 1,648,867 (NC SBE state composite abstract; certified 2026-11-24)'),
  ('Roy Cooper', -400135::bigint, 'NC', '611b26ff-6f63-43c7-89ba-cd3f8e8ed50f', 'won', '9ea9220c-a702-4b0a-8489-9308ddd036de',
   'NC State Board of Elections Certification of the Results of the General Election, 2026-11-24',
   'won the general 2026-11-03, Cooper 2,480,649 / Whatley 1,648,867 (NC SBE, certified 2026-11-24); the Senate term from 2027-01-03 follows'),
  ('Dan Osborn', -400132::bigint, 'NE', '390a8ae7-413b-4d8a-ac2f-aa57f11165d7', 'lost', NULL,
   'NE Board of State Canvassers Official Report, General Election November 3, 2026 (canvass book, 2026-11-30)',
   'lost the general 2026-11-03, Ricketts 382,401 / Osborn 338,741 (NE Board of State Canvassers official report)'),
  ('Annie Andrews', -400140::bigint, 'SC', '88aff432-f388-4e57-97b6-f939746a6b12', 'won', '4d4900b0-da7b-46a6-86db-c1b13bb8bcce',
   'SC Election Commission "Official Results" (Clarity 127300); State Board met 2026-11-11 to certify',
   'won the general 2026-11-03, Andrews 1,044,001 / Darline Graham 952,191 (SC Election Commission official results, certified 2026-11-11); the Senate term from 2027-01-03 follows'),
  ('Bert Mizusawa', NULL::bigint, 'VA', '9b1924a3-9e17-4da3-b80b-9e0ea110d499', 'lost', NULL,
   'VA ELECT enr.elections.virginia.gov 2026 November General isOfficialResults true',
   'lost the general 2026-11-03, Warner 2,251,718 / Mizusawa 1,393,864 (VA ELECT official results)'),
  ('Harriet M. Hageman', -56000::bigint, 'WY', '4d5a3109-51ed-4f4f-94d6-d1e3504a935d', 'won', '41cc7d22-aeff-4a52-9ab7-d4ffa2b2b247',
   'WY State Canvassing Board certified the statewide abstract as the official State Canvass, 2026-11-10',
   'won the general 2026-11-03, Hageman 122,174 / Byrd 65,105 (WY State Canvassing Board, certified 2026-11-10); the Senate term from 2027-01-03 follows'),
  ('James Byrd', -400143::bigint, 'WY', '9f2b085e-ae37-4a46-b161-bb04d8934e94', 'lost', NULL,
   'WY State Canvassing Board certified the statewide abstract as the official State Canvass, 2026-11-10',
   'lost the general 2026-11-03, Hageman 122,174 / Byrd 65,105 (WY State Canvassing Board, certified 2026-11-10)')
) AS v(person, ext, st, expect_term, outcome, winner_term, certified_by, why)
JOIN essentials.politicians  p ON p.full_name = v.person AND p.external_id IS NOT DISTINCT FROM v.ext
JOIN essentials.office_terms t ON t.politician_id = p.id AND t.id = v.expect_term::uuid
JOIN essentials.offices      o ON o.id = t.office_id
                              AND o.title = 'Candidate for U.S. Senate — ' || CASE v.st
     WHEN 'AK' THEN 'Alaska' WHEN 'AL' THEN 'Alabama' WHEN 'AR' THEN 'Arkansas' WHEN 'FL' THEN 'Florida'
     WHEN 'GA' THEN 'Georgia' WHEN 'IA' THEN 'Iowa' WHEN 'IL' THEN 'Illinois' WHEN 'KY' THEN 'Kentucky'
     WHEN 'LA' THEN 'Louisiana' WHEN 'MI' THEN 'Michigan' WHEN 'MN' THEN 'Minnesota' WHEN 'MS' THEN 'Mississippi'
     WHEN 'MT' THEN 'Montana' WHEN 'NC' THEN 'North Carolina' WHEN 'NE' THEN 'Nebraska'
     WHEN 'NH' THEN 'New Hampshire' WHEN 'OH' THEN 'Ohio' WHEN 'OK' THEN 'Oklahoma'
     WHEN 'SC' THEN 'South Carolina' WHEN 'TX' THEN 'Texas' WHEN 'VA' THEN 'Virginia'
     WHEN 'WV' THEN 'West Virginia' WHEN 'WY' THEN 'Wyoming' END;

-- Rows deliberately left open (race not settled by a certified state result). The pre-flight refuses
-- any target in this list, and the post-verify requires every one of them to be still open.
CREATE TEMP TABLE ca0615_left_open ON COMMIT DROP AS
SELECT v.person, v.term_id::uuid AS term_id, v.reason
FROM (VALUES
  ('Andy Barr', 'c3bc0db8-68b7-45fc-9388-e1efe98aa8a6', 'KY: no state certification or statewide total read (elect.ky.gov posts only the primary certification; results site blocks automated fetches)'),
  ('Charles Booker', 'c3f1fb7f-0cff-4e16-a784-2e7a46adaf8f', 'KY: no state certification or statewide total read'),
  ('Abdul El-Sayed', '8f3e1053-0132-4ebe-b679-21b2f1a6eb77', 'MI: Board of State Canvassers certified 2026-11-23, but no state file naming the Senate winner or totals could be read (mielections.us unreachable)'),
  ('Mike Rogers', '4084d123-1c39-4a76-9992-e14876cc9258', 'MI: certified, but Senate totals not read from a state source'),
  ('Scott Colom', '79b88534-b9c8-4396-9bdc-3f67c0145e96', 'MS: SOS results blocked; not shown certified; runoff question unsettled from a state source'),
  ('Kurt Alme', 'aa654856-976a-45fa-b820-951d7186c19c', 'MT: only unofficial results read (updated 2026-11-20); state canvass not read (sosmt.gov blocks)'),
  ('Alani Bankhead', 'c03f5d98-7b4f-4181-958e-11521e0d0531', 'MT: only unofficial results read'),
  ('Seth Bodnar', '72ba9ac1-50af-49fb-9023-8bcf7ebf2992', 'MT: only unofficial results read'),
  ('Chris Pappas', '1d3c4e98-6700-4964-922b-61f8dd878319', 'NH: sos.nh.gov blocks automated fetches; no state result read'),
  ('John Sununu', '13aa6dae-522b-4940-b602-b79612739beb', 'NH: no state result read'),
  ('Sherrod Brown', '00b4ceb9-d3f8-4ce7-905e-b8dae0c6daed', 'OH: Ohio SOS sites return a bot check; no state result read'),
  ('Kevin Hern', '4837fefc-aacd-4286-a2e9-7bfc9b3ab03f', 'OK: page headed Official Results but the vote data needs a login; totals not read'),
  ('N''Kiyla Thomas', 'b12cdef4-27ae-47f5-b336-0e4cb75b5b23', 'OK: totals not read'),
  ('James Talarico', 'f65fe8c4-689d-429c-af70-bf87e59f53e3', 'TX: state results site flags the 2026 general unofficial ("O":"N"); no state canvass record found'),
  ('Ken Paxton', '8d88a290-98fe-42d9-a663-2a3214da7ffc', 'TX: not shown certified'),
  ('Rachel Fetty Anderson', 'f63e1eca-2360-4542-a116-886a3e2bc646', 'WV: results page "Unofficial Results", 52 of 55 counties canvassed')
) AS v(person, term_id, reason);

-- Counts the post-verify compares against, taken before anything is written.
CREATE TEMP TABLE ca0615_baseline ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.offices_missing_terms) AS missing_total,
       (SELECT count(*) FILTER (WHERE o.is_vacant) FROM essentials.offices_missing_terms m
          JOIN essentials.offices o ON o.id = m.office_id) AS missing_flagged,
       (SELECT count(*) FILTER (WHERE NOT o.is_vacant) FROM essentials.offices_missing_terms m
          JOIN essentials.offices o ON o.id = m.office_id) AS missing_unflagged,
       (SELECT count(*) FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
         WHERE o.title LIKE 'Candidate for%' AND t.term_end IS NULL) AS open_placeholders,
       (SELECT count(*) FROM essentials.office_terms t JOIN ca0615_close c ON c.term_id = t.id
         WHERE t.term_end IS NULL) AS open_targets;

-- isIncumbentSql() (backend/src/lib/incumbency.ts), character for character, for every target person.
-- It excludes 'Candidate for%' titles, so closing these terms must not change a single answer.
CREATE TEMP TABLE ca0615_incumbent_before ON COMMIT DROP AS
SELECT p.id AS politician_id,
       EXISTS (
      SELECT 1
        FROM essentials.current_office_holders coh_inc
        JOIN essentials.offices o_inc ON o_inc.id = coh_inc.office_id
       WHERE coh_inc.politician_id = p.id
         AND COALESCE(o_inc.title, '') NOT ILIKE 'Candidate for%'
    ) AS is_incumbent
  FROM essentials.politicians p
 WHERE p.id IN (SELECT politician_id FROM ca0615_close);

DO $$
DECLARE n int; d int; e int;
BEGIN
  SELECT count(*), count(DISTINCT politician_id) INTO n, d FROM ca0615_close;
  e := 18;   -- rows in the target list above
  IF n <> e OR d <> e THEN
    RAISE EXCEPTION 'PRE: resolved % target term rows for % people, expected % / % — a name, external_id, '
                    'term id or office title changed', n, d, e, e;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- PRE-FLIGHT
-- ---------------------------------------------------------------------------
DO $$
DECLARE r record; n int;
BEGIN
  FOR r IN SELECT * FROM ca0615_close LOOP
    -- 🔴 THE CERTIFICATION GATE. A row closes only on the state's certified result.
    IF r.certified_by IS NULL OR btrim(r.certified_by) = '' THEN
      RAISE EXCEPTION 'PRE: % (%) has no certified state result recorded — leave the term open', r.person, r.st;
    END IF;
    IF EXISTS (SELECT 1 FROM ca0615_left_open l WHERE l.term_id = r.term_id OR l.person = r.person) THEN
      RAISE EXCEPTION 'PRE: % (%) is on the left-open list (runoff, recount or not certified) — refusing to close',
                      r.person, r.st;
    END IF;
    IF r.outcome NOT IN ('won', 'lost') THEN
      RAISE EXCEPTION 'PRE: % outcome % is neither won nor lost', r.person, r.outcome;
    END IF;

    -- The placeholder holds exactly this one term.
    SELECT count(*) INTO n FROM essentials.office_terms WHERE office_id = r.office_id;
    IF n <> 1 THEN
      RAISE EXCEPTION 'PRE: % office % holds % term rows, expected exactly 1', r.person, r.office_id, n;
    END IF;

    -- Untouched (the open 1459 backfill row, exactly as recorded in the header) or already closed by
    -- THIS migration. Anything else is a hand edit made since authoring; do not overwrite it.
    IF NOT EXISTS (
      SELECT 1 FROM essentials.office_terms t
       WHERE t.id = r.term_id AND t.term_start IS NULL AND t.start_precision = 'unknown'
         AND (   (t.term_end IS NULL AND t.how_ended IS NULL AND t.source NOT LIKE '%CA_0615%')
              OR (t.term_end = DATE '2026-11-03' AND t.how_ended IS NOT DISTINCT FROM r.how_ended
                  AND t.source LIKE '%candidacy closed by CA_0615%'))
    ) THEN
      RAISE EXCEPTION 'PRE: % term % is neither the open 1459 backfill row nor the CA_0615-closed row — '
                      'someone changed it; review', r.person, r.term_id;
    END IF;

    -- A winner closes only into a 2027 Senate term for the same state. A loser must have none.
    IF r.outcome = 'won' THEN
      IF r.winner_term IS NULL OR NOT EXISTS (
           SELECT 1 FROM essentials.office_terms t2 JOIN essentials.offices o2 ON o2.id = t2.office_id
            WHERE t2.id = r.winner_term AND t2.politician_id = r.politician_id
              AND t2.term_start = DATE '2027-01-03' AND o2.representing_state = r.st
              AND o2.title NOT LIKE 'Candidate for%') THEN
        RAISE EXCEPTION 'PRE: winner % (%) has no 2027-01-03 Senate term % — do not close a winner into nothing',
                        r.person, r.st, r.winner_term;
      END IF;
    ELSE
      IF r.winner_term IS NOT NULL OR EXISTS (
           SELECT 1 FROM essentials.office_terms t2 JOIN essentials.offices o2 ON o2.id = t2.office_id
            JOIN essentials.districts dd ON dd.id = o2.district_id
            WHERE t2.politician_id = r.politician_id AND t2.term_start >= DATE '2027-01-01'
              AND dd.district_type = 'NATIONAL_UPPER') THEN
        RAISE EXCEPTION 'PRE: loser % (%) holds a 2027 Senate term — results and data disagree; review', r.person, r.st;
      END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM essentials.offices WHERE id = r.office_id AND (is_vacant OR vacant_since IS NOT NULL)) THEN
      RAISE EXCEPTION 'PRE: % office % is flagged vacant — unexpected for a candidacy placeholder', r.person, r.office_id;
    END IF;
  END LOOP;
END $$;

-- ▼▼ office_terms incumbency guard, BLOCK A (migrations/_templates/office_terms_incumbency_guard.sql) ▼▼

-- @incumbency-decision: gated — closes 34-or-fewer placeholder candidacy terms at 2026-11-03 inclusive; the 2026-11-03 races still see each candidate on their placeholder that day, so no race answer should move

CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM ca0615_close);

-- ▲▲ END OF BLOCK A ▲▲

-- ---------------------------------------------------------------------------
-- 1. Close each term at election day. Guarded on term_end IS NULL: a re-run touches 0 rows and cannot
--    overwrite a date corrected by hand.
-- ---------------------------------------------------------------------------
UPDATE essentials.office_terms t
   SET term_end  = DATE '2026-11-03',
       how_ended = c.how_ended,
       source    = t.source || ' | candidacy closed by CA_0615 on 2026-12-08: ' || c.why
  FROM ca0615_close c
 WHERE t.id = c.term_id
   AND t.term_end IS NULL;

-- ▼▼ office_terms incumbency guard, BLOCK B ▼▼
DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca0615_close;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;
-- ▲▲ END OF BLOCK B ▲▲

-- ---------------------------------------------------------------------------
-- VERIFY
-- ---------------------------------------------------------------------------
DO $$
DECLARE r record; b record; n int; f int; u int;
BEGIN
  FOR r IN SELECT * FROM ca0615_close LOOP
    IF NOT EXISTS (
      SELECT 1 FROM essentials.office_terms
       WHERE id = r.term_id AND term_end = DATE '2026-11-03' AND how_ended IS NOT DISTINCT FROM r.how_ended
         AND term_start IS NULL AND start_precision = 'unknown'
         AND source LIKE '%candidacy closed by CA_0615%'
    ) THEN
      RAISE EXCEPTION 'POST: % term % did not close to 2026-11-03 / %', r.person, r.term_id, coalesce(r.how_ended, 'NULL');
    END IF;

    -- THE POINT: the candidacy no longer resolves as current.
    IF EXISTS (SELECT 1 FROM essentials.office_current_holder
                WHERE office_id = r.office_id AND politician_id = r.politician_id) THEN
      RAISE EXCEPTION 'POST: % still resolves as the current holder of the placeholder', r.person;
    END IF;

    -- History: election day still answers; the day after does not.
    IF NOT EXISTS (SELECT 1 FROM essentials.office_holders_as_of(DATE '2026-11-03') h
                    WHERE h.office_id = r.office_id AND h.politician_id = r.politician_id) THEN
      RAISE EXCEPTION 'POST: office_holders_as_of(2026-11-03) lost % — election day is the last day', r.person;
    END IF;
    IF EXISTS (SELECT 1 FROM essentials.office_holders_as_of(DATE '2026-11-04') h WHERE h.office_id = r.office_id) THEN
      RAISE EXCEPTION 'POST: office_holders_as_of(2026-11-04) still returns the % placeholder', r.person;
    END IF;

    -- A winner's 2027 term is untouched and still begins 2027-01-03.
    IF r.outcome = 'won' AND NOT EXISTS (
         SELECT 1 FROM essentials.office_terms WHERE id = r.winner_term AND politician_id = r.politician_id
            AND term_start = DATE '2027-01-03' AND term_end IS NULL) THEN
      RAISE EXCEPTION 'POST: winner % 2027 term % changed', r.person, r.winner_term;
    END IF;

    -- The office is kept, holds its one (closed) term, and is NOT flagged vacant.
    SELECT count(*) INTO n FROM essentials.office_terms WHERE office_id = r.office_id;
    IF n <> 1 THEN
      RAISE EXCEPTION 'POST: % office % holds % term rows, expected 1', r.person, r.office_id, n;
    END IF;
    IF EXISTS (SELECT 1 FROM essentials.offices WHERE id = r.office_id AND (is_vacant OR vacant_since IS NOT NULL)) THEN
      RAISE EXCEPTION 'POST: % office % was flagged vacant', r.person, r.office_id;
    END IF;
  END LOOP;

  -- isIncumbentSql() gives every target person the same answer as before.
  SELECT count(*) INTO n
    FROM ca0615_incumbent_before ib JOIN essentials.politicians p ON p.id = ib.politician_id
   WHERE ib.is_incumbent IS DISTINCT FROM EXISTS (
      SELECT 1
        FROM essentials.current_office_holders coh_inc
        JOIN essentials.offices o_inc ON o_inc.id = coh_inc.office_id
       WHERE coh_inc.politician_id = p.id
         AND COALESCE(o_inc.title, '') NOT ILIKE 'Candidate for%'
    );
  IF n <> 0 THEN
    RAISE EXCEPTION 'POST: isIncumbentSql() changed for % target people', n;
  END IF;

  -- Every left-open row is still open, untouched.
  SELECT count(*) INTO n FROM ca0615_left_open l JOIN essentials.office_terms t ON t.id = l.term_id
   WHERE t.term_end IS NULL AND t.source NOT LIKE '%CA_0615%';
  IF n <> (SELECT count(*) FROM ca0615_left_open) THEN
    RAISE EXCEPTION 'POST: % of % left-open rows are still open and untouched', n, (SELECT count(*) FROM ca0615_left_open);
  END IF;

  -- Nothing else moved: exactly the targets that were open are now closed.
  SELECT * INTO b FROM ca0615_baseline;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
   WHERE o.title LIKE 'Candidate for%' AND t.term_end IS NULL;
  IF n <> b.open_placeholders - b.open_targets THEN
    RAISE EXCEPTION 'POST: % open "Candidate for" terms, expected % - %', n, b.open_placeholders, b.open_targets;
  END IF;

  -- Drift, all three parts, must not move (closing a term never orphans an office).
  SELECT count(*), count(*) FILTER (WHERE o.is_vacant), count(*) FILTER (WHERE NOT o.is_vacant)
    INTO n, f, u
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  IF n <> b.missing_total OR f <> b.missing_flagged OR u <> b.missing_unflagged THEN
    RAISE EXCEPTION 'POST: offices_missing_terms moved %/%/% -> %/%/%', b.missing_total, b.missing_flagged,
                    b.missing_unflagged, n, f, u;
  END IF;
  IF u > 235 THEN
    RAISE EXCEPTION 'POST: unflagged drift % is above the 235 baseline', u;
  END IF;

  SELECT count(*) INTO n FROM ca0615_close;
  RAISE NOTICE 'CA_0615 applied: % of % candidacy terms closed this run; open "Candidate for" terms % -> %; drift %/%/%',
               b.open_targets, n, b.open_placeholders, b.open_placeholders - b.open_targets,
               b.missing_total, b.missing_flagged, b.missing_unflagged;
END $$;

COMMIT;
