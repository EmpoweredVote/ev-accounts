-- CA_0527 — Idaho: re-seat the 20 legislative seats our seating still shows held by members who left.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- The 2.2 service-history check (CA_0514, PR #1835) found 20 Idaho members OFF-ROSTER. All 20 are fixed here.
--
-- WHY THE DATE IS 2026-12-01
--   Idaho legislators' terms begin on December 1 after the general election (Idaho Code 67-404). The members
--   elected on 2026-11-03 took office on 2026-12-01. Each outgoing term ends 2026-11-30; each new term starts
--   2026-12-01. One exception, House 9A, below.
--
-- WHO SITS — SOURCES, READ 2026-12-05
--   The Legislature's House and Senate membership pages (legislature.idaho.gov/house/house-membership/,
--   /senate/senate-membership/). They list the term that began 2026-12-01 (their photos are the 2027 directory's).
--   Every seat of both chambers (70 + 35) was compared with our holder by surname plus a given name: 85 agree, these
--   20 do not. Each new member's own page is cited per seat below.
--
-- 🔴 HOUSE 1A IS A NAMESAKE: Mark Sauter -> Jane L. Sauter. A different person (her page: "1st term", homemaker,
--   spouse Steve). A seat check by surname alone keeps the wrong person; this file seats her as a new row.
--
-- HOUSE 9A: JOHN SHIRTS LEFT IN OCTOBER, AND THE SEAT WAS EMPTY FOR 26 DAYS
--   Shirts became U.S. Attorney for the District of Idaho, appointed effective and sworn in Sunday 2026-10-18 (Idaho
--   Capital Sun, 2026-10-19, citing the DOJ release). He could not hold both offices, so his term ends 2026-10-17.
--   (A governor's spokesperson is reported to have given 2026-10-17 as his resignation date; that report was not read
--   at its source, so the date rests on the swearing-in.) The Governor appointed Kimberly Royer on Friday 2026-11-13
--   (gov.idaho.gov press release of that date: "to replace John Shirts ... Royer will serve the remainder of Shirts'
--   term"). Her term starts 2026-11-13, how_started 'appointed'. She still holds the seat in the term that began
--   2026-12-01 (her page: "District 9 House Seat A 2nd term"), so her term stays open; it is one row, not two.
--   This file closes Shirts' term explicitly BEFORE seating Royer, because seat_officeholder would close it at
--   2026-11-12 and publish him as sitting through the 26 empty days.
--   ⚠ The empty days are a gap between two terms; no vacancy flag is set, because the seat is held today.
--
-- HOUSE 22A: John Vander Woude -> Kelly Walton ("1st term"). The task list had no name for this seat; the
--   membership page gives it.
--
-- THE SEATS (office -> outgoing member -> incoming member)
--   lower-1A   7489f337-e7d9-4b14-bcf0-49b9cc7f696a  Mark Sauter                -> Jane L. Sauter
--   lower-6A   161da709-d9be-4010-9b9b-fe23b31d9458  Lori Ann McCann            -> Colton Bennett
--   lower-8B   79dd8849-7007-4cce-a7fa-c06fd9797d9d  Faye Thompson              -> Brian Beckley
--   lower-9A   8642ff4b-9af7-423a-bd42-85c00394756e  John Shirts                -> Kimberly Royer  [from 2026-11-13, appointed]
--   lower-11B  f3352cef-29a5-4b0c-9a11-3f40057d7e54  Lucas B. Cayler            -> Debra "Debbie" K. Geyer
--   lower-15B  dc95783c-1391-4db4-9f90-b79c0a1da7a7  Dori Healey                -> Jae' M. Etchart
--   lower-16A  591b8434-f5df-46bb-a40e-5189234d7b62  Soñia R. Galaviz           -> Megan Woller
--   lower-22A  2e3ebb86-2bf3-442c-8ce0-c4000a517128  John Vander Woude          -> Kelly Walton
--   lower-24B  ef018fdb-7b56-4beb-8372-67f9df92a4e6  Steve Miller               -> Chance B. Requa
--   lower-25A  d867c599-ae78-46c5-bf0d-b3d04b41768f  Don Hall                   -> Grayson Stone
--   lower-25B  8f0bba00-318e-4aa7-a0fe-19e6e792e8ba  David J. Leavitt           -> Cherie Vollmer
--   lower-26A  24d45040-91ea-4e11-9895-acc6afc07a08  Mike J. Pohanka            -> Anita G. Janis
--   lower-26B  8c6985df-7043-4c5c-8011-62bedc1f8676  Jack Nelsen                -> Kevin Marsh
--   lower-29A  224e6822-0844-4772-89d2-10e03fa6a54a  Dustin Manwaring           -> Mary Elizabeth Shea
--   lower-29B  b07d2a5e-9f8a-4031-926f-5118122ced4d  Tanya Burgoyne             -> Nathan "Nate" Roberts
--   upper-1    6c924488-abe3-42b3-9a64-9f784c0f45fd  James W. "Jim" Woodward    -> Scott Herndon
--   upper-15   972faa24-8b60-45b6-a9af-7d73d37459b0  Codi Galloway              -> Nancy Gregory
--   upper-16   a2b39752-7500-4384-85f0-763021bbd7cb  Alison "Ali" Rabe          -> Soñia R. Galaviz  (moved from lower-16A)
--   upper-24   45402c0a-2687-4058-bba4-9bb700cb7bb8  Glenneda Zuiderveld        -> Brent Reinke
--   upper-25   c1ababd8-6dd9-4fd6-9a1f-8562abe35d6c  Joshua Kohl                -> Casey Hunter Swensen
--
-- PEOPLE
--   19 new politician rows (none of these first+last names is on any active row: checked 2026-12-05, and the
--   politician_name_duplicate_guard trigger would refuse a collision). Scott Herndon is a returning senator
--   (Senate 2022-2024 per his page) whom we never held.
--   1 existing row reused: Soñia R. Galaviz moves from House 16A to Senate 16. Same person: her Senate card's photo
--   is Galaviz7862.jpg, and our row carries id-member 7862. Her House 16A term is closed by Megan Woller's seating.
--   ⚠ Open States (openstates/people @ dc7154ac, 2026-12-04, still the newest commit on 2026-12-05) has none of the
--   19 new people. Task 2.9b's proposal will report them unmatched until Open States adds them.
--
-- WHAT THIS FILE OVERWRITES
--   The 20 outgoing terms below, each read 2026-12-05 with term_end NULL and how_ended NULL. Each becomes term_end
--   2026-11-30 (House 9A: 2026-10-17, how_ended 'resigned'), how_ended 'term_expired', and gets
--   " | closed CA_0527: ..." appended to its source, so `source LIKE '%CA_0527%'` finds every row this file wrote.
--   term 836eb4be-94d0-42b1-b60d-9eaf0bb27dce  Mark Sauter                term_start 2022-12-01 (day)
--   term 59cbd645-fb6c-4e09-8090-024bb779c9cb  Lori Ann McCann            term_start 2021-05-17 (day)
--   term e45c28db-1b85-48ba-8e7c-fd3aecaa262d  Faye Thompson              term_start 2024-12-01 (day)
--   term abf16b24-5c4f-49dc-8ee1-b566988378f4  John Shirts                term_start 2024-12-01 (day)
--   term 165920dc-a077-462a-aa87-060e2cd22f11  Lucas B. Cayler            term_start 2024-12-01 (day)
--   term 71187a9c-24ad-433d-a6ad-b945615de27f  Dori Healey                term_start 2022-12-01 (day)
--   term 340e1aa9-d596-429d-955e-6493bf7fa3c3  Soñia R. Galaviz           term_start 2022-12-01 (day)
--   term 61c8f94d-fd7a-4908-9b6a-63d607c5411f  John Vander Woude          term_start 2012-12-01 (day)
--   term 1613c4ed-cafd-4e21-900a-a87f2d94ade4  Steve Miller               term_start 2022-12-01 (day)
--   term ad6c3cc4-fb60-4e07-a3f5-e855aa2a1fd0  Don Hall                   term_start 2025-12-12 (day)
--   term e8cac5a7-5a81-4235-af53-08aa5027a920  David J. Leavitt           term_start 2024-12-01 (day)
--   term 698a2046-a1ad-4709-8aac-607df6dd52b4  Mike J. Pohanka            term_start 2024-12-01 (day)
--   term bb441f66-3695-4843-9a58-72a4aa14d46f  Jack Nelsen                term_start 2022-12-01 (day)
--   term 6bf3885d-a0c1-4f4b-b74f-3320f8d81fbf  Dustin Manwaring           term_start 2020-12-01 (day)
--   term 00c328bb-e177-4336-95d4-f327bba876bd  Tanya Burgoyne             term_start 2024-12-01 (day)
--   term b059f779-c157-4d96-b2b4-8d7b81b99758  James W. "Jim" Woodward    term_start 2024-12-01 (day)
--   term eb3f5f7d-c98d-42ca-bb6e-20a590e851b1  Codi Galloway              term_start 2024-12-01 (day)
--   term ace29ec3-7d1d-4975-afe1-d6da91eb5571  Alison "Ali" Rabe          term_start 2022-12-01 (day)
--   term 76ea713f-cee8-4aa0-b8ce-31e6d15a3351  Glenneda Zuiderveld        term_start 2022-12-01 (day)
--   term 75af0d20-2a5c-45a3-8061-e2a17b3941b3  Joshua Kohl                term_start 2024-12-01 (day)
--
-- CONTROLS
--   * The seat count still equals the chamber size (Senate 35, House 70), every seat held, nobody in two seats.
--   * Three seats checked by hand on the member's own page: 1A Jane L. Sauter, 9A Kimberly Royer, 22A Kelly Walton.
--   * Drift (offices_missing_terms) is unchanged: every office here already had a term.
--   * Gates P1-P4 and V1-V8 were each watched failing in a rolled-back dry run, one tamper at a time, each on its own
--     message (13 controls, run on CA_0527; CA_0526, CA_0527 and CA_0528 are generated from one template and differ
--     only in their data and CA_0527's V8). The incumbency guard is UNTESTED here: none of the people touched has a
--     2026 race row (its NOTICE reports 0), so it has nothing to read. Recorded as untested, not as passing.

BEGIN;

CREATE TEMP TABLE _ca_0527_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid NOT NULL, old_pid uuid NOT NULL, old_name text, old_start date,
  new_pid uuid NOT NULL, new_full text, new_first text, new_last text, is_new boolean,
  term_start date NOT NULL, how_started text, close_on date NOT NULL, explicit_close boolean,
  src text NOT NULL, close_src text
) ON COMMIT DROP;
INSERT INTO _ca_0527_plan VALUES
  ('7489f337-e7d9-4b14-bcf0-49b9cc7f696a'::uuid, 'lower-1A', 'STATE_LOWER', 'State House District 1', 'Representative, Seat A', '836eb4be-94d0-42b1-b60d-9eaf0bb27dce'::uuid, '6e2da2f9-81b9-4226-a641-88d7b7878f22'::uuid, 'Mark Sauter', DATE '2022-12-01', '7fe71f7e-5e4c-5e2a-ad68-4b946af96d3c'::uuid, 'Jane L. Sauter', 'Jane', 'Sauter', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3coshy/, read 2026-12-05: "Jane L. Sauter", District 1, Seat A. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('161da709-d9be-4010-9b9b-fe23b31d9458'::uuid, 'lower-6A', 'STATE_LOWER', 'State House District 6', 'Representative, Seat A', '59cbd645-fb6c-4e09-8090-024bb779c9cb'::uuid, '8c209568-6c76-4b3d-8968-c8225aadd76f'::uuid, 'Lori Ann McCann', DATE '2021-05-17', '315afa30-0cda-5a3d-9fa3-05a6a97ed183'::uuid, 'Colton Bennett', 'Colton', 'Bennett', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3coshz/, read 2026-12-05: "Colton Bennett", District 6, Seat A. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('79dd8849-7007-4cce-a7fa-c06fd9797d9d'::uuid, 'lower-8B', 'STATE_LOWER', 'State House District 8', 'Representative, Seat B', 'e45c28db-1b85-48ba-8e7c-fd3aecaa262d'::uuid, '3f7ca043-3891-45a1-bc73-d2b552af0ef5'::uuid, 'Faye Thompson', DATE '2024-12-01', '9f4d16c7-958f-5732-be31-a07d2a7ee56b'::uuid, 'Brian Beckley', 'Brian', 'Beckley', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi0/, read 2026-12-05: "Brian Beckley", District 8, Seat B. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('8642ff4b-9af7-423a-bd42-85c00394756e'::uuid, 'lower-9A', 'STATE_LOWER', 'State House District 9', 'Representative, Seat A', 'abf16b24-5c4f-49dc-8ee1-b566988378f4'::uuid, 'ee44a618-dc5d-454a-b85a-10a807767312'::uuid, 'John Shirts', DATE '2024-12-01', '77f9ecb7-6507-5b20-8d84-31ba044747fc'::uuid, 'Kimberly Royer', 'Kimberly', 'Royer', true, DATE '2026-11-13', 'appointed', DATE '2026-10-17', true,
   'Office of the Governor press release "Kimberly Royer appointed to Idaho House of Representatives", Friday November 13, 2026 (gov.idaho.gov/pressrelease/kimberly-royer-appointed-to-idaho-house-of-representatives/): "Governor Brad Little announced today he appointed Kimberly Royer of Cambridge, Idaho, to replace John Shirts ... Royer will serve the remainder of Shirts'' term as representative for Idaho legislative District 9, Seat A." Still seated for the term that began 2026-12-01: House membership page and https://legislature.idaho.gov/legislators/3cosiz/, read 2026-12-05 ("District 9 House Seat A 2nd term"). term_start = the appointment date in the release. CA_0527',
   'John Shirts left the House to become U.S. Attorney for the District of Idaho, appointed effective and sworn in Sunday 2026-10-18 (Idaho Capital Sun, Christina Lords, 2026-10-19, idahocapitalsun.com/2026/10/19/idaho-legislator-selected-to-serve-as-states-next-u-s-attorney-after-davis-retires/, citing the DOJ release). He could not hold both, so his last day in the seat is 2026-10-17 at the latest; the seat was empty from 2026-10-18 until Kimberly Royer''s appointment on 2026-11-13. CA_0527'),
  ('f3352cef-29a5-4b0c-9a11-3f40057d7e54'::uuid, 'lower-11B', 'STATE_LOWER', 'State House District 11', 'Representative, Seat B', '165920dc-a077-462a-aa87-060e2cd22f11'::uuid, '67d848f4-7d9e-4015-ac4f-61a5da7a21f0'::uuid, 'Lucas B. Cayler', DATE '2024-12-01', 'a1420125-0652-52f1-977b-ba19cee6e84b'::uuid, 'Debra "Debbie" K. Geyer', 'Debra', 'Geyer', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi1/, read 2026-12-05: "Debra "Debbie" K. Geyer", District 11, Seat B. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('dc95783c-1391-4db4-9f90-b79c0a1da7a7'::uuid, 'lower-15B', 'STATE_LOWER', 'State House District 15', 'Representative, Seat B', '71187a9c-24ad-433d-a6ad-b945615de27f'::uuid, 'fba337cd-cb66-4d64-8a43-4d69992fc6ec'::uuid, 'Dori Healey', DATE '2022-12-01', '23a8a3b8-aa39-5e3d-b796-1636e4b14a6d'::uuid, 'Jae'' M. Etchart', 'Jae''', 'Etchart', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi2/, read 2026-12-05: "Jae'' M. Etchart", District 15, Seat B. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('591b8434-f5df-46bb-a40e-5189234d7b62'::uuid, 'lower-16A', 'STATE_LOWER', 'State House District 16', 'Representative, Seat A', '340e1aa9-d596-429d-955e-6493bf7fa3c3'::uuid, 'b84abe58-4f68-4724-a815-45f090258f45'::uuid, 'Soñia R. Galaviz', DATE '2022-12-01', '7bfb0e54-ae1b-5c05-9029-d486237d446b'::uuid, 'Megan Woller', 'Megan', 'Woller', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi3/, read 2026-12-05: "Megan Woller", District 16, Seat A. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('2e3ebb86-2bf3-442c-8ce0-c4000a517128'::uuid, 'lower-22A', 'STATE_LOWER', 'State House District 22', 'Representative, Seat A', '61c8f94d-fd7a-4908-9b6a-63d607c5411f'::uuid, '8f327135-b372-4b51-8b04-54ed91b94053'::uuid, 'John Vander Woude', DATE '2012-12-01', 'b2f6d7f4-649f-52c3-9f15-b9fa8e4c45a6'::uuid, 'Kelly Walton', 'Kelly', 'Walton', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi4/, read 2026-12-05: "Kelly Walton", District 22, Seat A. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('ef018fdb-7b56-4beb-8372-67f9df92a4e6'::uuid, 'lower-24B', 'STATE_LOWER', 'State House District 24', 'Representative, Seat B', '1613c4ed-cafd-4e21-900a-a87f2d94ade4'::uuid, '86721e5a-5736-4996-8c33-f9e9e0acd177'::uuid, 'Steve Miller', DATE '2022-12-01', '48d30680-a4ae-5ec5-9a09-e7b830b1538b'::uuid, 'Chance B. Requa', 'Chance', 'Requa', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3coshh/, read 2026-12-05: "Chance B. Requa", District 24, Seat B. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('d867c599-ae78-46c5-bf0d-b3d04b41768f'::uuid, 'lower-25A', 'STATE_LOWER', 'State House District 25', 'Representative, Seat A', 'ad6c3cc4-fb60-4e07-a3f5-e855aa2a1fd0'::uuid, '0e56267e-3620-43b6-8faa-23ce463aa9fd'::uuid, 'Don Hall', DATE '2025-12-12', '50fbc861-94d1-5c49-86c5-0c706af4118c'::uuid, 'Grayson Stone', 'Grayson', 'Stone', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3coshi/, read 2026-12-05: "Grayson Stone", District 25, Seat A. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('8f0bba00-318e-4aa7-a0fe-19e6e792e8ba'::uuid, 'lower-25B', 'STATE_LOWER', 'State House District 25', 'Representative, Seat B', 'e8cac5a7-5a81-4235-af53-08aa5027a920'::uuid, '0601a401-896c-4399-9596-a8f7c4eb04c7'::uuid, 'David J. Leavitt', DATE '2024-12-01', '1d588fe2-2561-5f27-ba8a-02476c08db6b'::uuid, 'Cherie Vollmer', 'Cherie', 'Vollmer', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi5/, read 2026-12-05: "Cherie Vollmer", District 25, Seat B. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('24d45040-91ea-4e11-9895-acc6afc07a08'::uuid, 'lower-26A', 'STATE_LOWER', 'State House District 26', 'Representative, Seat A', '698a2046-a1ad-4709-8aac-607df6dd52b4'::uuid, '4fdfd52d-8251-4383-a64e-6dea2ee9209b'::uuid, 'Mike J. Pohanka', DATE '2024-12-01', '41ee75e9-7e32-5632-a1a0-4e9c30b2c00f'::uuid, 'Anita G. Janis', 'Anita', 'Janis', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi6/, read 2026-12-05: "Anita G. Janis", District 26, Seat A. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('8c6985df-7043-4c5c-8011-62bedc1f8676'::uuid, 'lower-26B', 'STATE_LOWER', 'State House District 26', 'Representative, Seat B', 'bb441f66-3695-4843-9a58-72a4aa14d46f'::uuid, '147f0b19-545d-4981-97ca-f91f2df11958'::uuid, 'Jack Nelsen', DATE '2022-12-01', 'e3ddcc3d-bae5-56f0-a7a6-1979ee2bcebb'::uuid, 'Kevin Marsh', 'Kevin', 'Marsh', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi7/, read 2026-12-05: "Kevin Marsh", District 26, Seat B. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('224e6822-0844-4772-89d2-10e03fa6a54a'::uuid, 'lower-29A', 'STATE_LOWER', 'State House District 29', 'Representative, Seat A', '6bf3885d-a0c1-4f4b-b74f-3320f8d81fbf'::uuid, 'e3989523-9fb8-4d9c-8229-91dcaae5baa9'::uuid, 'Dustin Manwaring', DATE '2020-12-01', '62348c16-6656-5d52-8af1-4dedabba475a'::uuid, 'Mary Elizabeth Shea', 'Mary', 'Shea', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3cosi8/, read 2026-12-05: "Mary Elizabeth Shea", District 29, Seat A. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('b07d2a5e-9f8a-4031-926f-5118122ced4d'::uuid, 'lower-29B', 'STATE_LOWER', 'State House District 29', 'Representative, Seat B', '00c328bb-e177-4336-95d4-f327bba876bd'::uuid, '36806299-b8fc-4861-beab-ef896fbca277'::uuid, 'Tanya Burgoyne', DATE '2024-12-01', '2f78982c-d3f0-51d2-b664-92fc67efee5c'::uuid, 'Nathan "Nate" Roberts', 'Nathan', 'Roberts', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature House membership page (legislature.idaho.gov/house/house-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/c2mi0/, read 2026-12-05: "Nathan "Nate" Roberts", District 29, Seat B. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('6c924488-abe3-42b3-9a64-9f784c0f45fd'::uuid, 'upper-1', 'STATE_UPPER', 'State Senate District 1', 'Senator', 'b059f779-c157-4d96-b2b4-8d7b81b99758'::uuid, '58489a4d-2ccc-4579-a82f-8bf5dbe15c88'::uuid, 'James W. "Jim" Woodward', DATE '2024-12-01', 'b500c978-8248-5b28-906a-9978f7fafeb5'::uuid, 'Scott Herndon', 'Scott', 'Herndon', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature Senate membership page (legislature.idaho.gov/senate/senate-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/c2mfj/, read 2026-12-05: "Scott Herndon", District 1. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('972faa24-8b60-45b6-a9af-7d73d37459b0'::uuid, 'upper-15', 'STATE_UPPER', 'State Senate District 15', 'Senator', 'eb3f5f7d-c98d-42ca-bb6e-20a590e851b1'::uuid, '165c75cf-f77b-4969-be04-410aadbeac5f'::uuid, 'Codi Galloway', DATE '2024-12-01', 'acc6d939-d211-5b4f-bf05-819f000c2255'::uuid, 'Nancy Gregory', 'Nancy', 'Gregory', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature Senate membership page (legislature.idaho.gov/senate/senate-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3coshv/, read 2026-12-05: "Nancy Gregory", District 15. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('a2b39752-7500-4384-85f0-763021bbd7cb'::uuid, 'upper-16', 'STATE_UPPER', 'State Senate District 16', 'Senator', 'ace29ec3-7d1d-4975-afe1-d6da91eb5571'::uuid, '8992ea0b-027b-473c-9fb4-4814501560cd'::uuid, 'Alison "Ali" Rabe', DATE '2022-12-01', 'b84abe58-4f68-4724-a815-45f090258f45'::uuid, 'Soñia R. Galaviz', 'Soñia', 'Galaviz', false, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature Senate membership page (legislature.idaho.gov/senate/senate-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/c2mhy/, read 2026-12-05: "Soñia R. Galaviz", District 16. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('45402c0a-2687-4058-bba4-9bb700cb7bb8'::uuid, 'upper-24', 'STATE_UPPER', 'State Senate District 24', 'Senator', '76ea713f-cee8-4aa0-b8ce-31e6d15a3351'::uuid, '20216a1b-ae82-4490-97e2-2ab05be4e116'::uuid, 'Glenneda Zuiderveld', DATE '2022-12-01', '364f37dd-cb2e-57d1-b069-88eea8d680aa'::uuid, 'Brent Reinke', 'Brent', 'Reinke', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature Senate membership page (legislature.idaho.gov/senate/senate-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3coshw/, read 2026-12-05: "Brent Reinke", District 24. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL),
  ('c1ababd8-6dd9-4fd6-9a1f-8562abe35d6c'::uuid, 'upper-25', 'STATE_UPPER', 'State Senate District 25', 'Senator', '75af0d20-2a5c-45a3-8061-e2a17b3941b3'::uuid, 'edff5ef5-390e-4a4f-ab1d-22ae0850ae57'::uuid, 'Joshua Kohl', DATE '2024-12-01', '0d3e5121-728b-5c42-bd22-f300a0af90b9'::uuid, 'Casey Hunter Swensen', 'Casey', 'Swensen', true, DATE '2026-12-01', 'elected', DATE '2026-11-30', false,
   'Idaho Legislature Senate membership page (legislature.idaho.gov/senate/senate-membership/, 2027 directory photos) and member page https://legislature.idaho.gov/legislators/3coshx/, read 2026-12-05: "Casey Hunter Swensen", District 25. Term began 2026-12-01 (Idaho Code 67-404). CA_0527',
   NULL);

CREATE TEMP TABLE _ca_0527_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0527_plan;
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0527 P1: plan has % rows, expected 20', n; END IF;

  -- P1: every pinned office is the seat the plan names.
  SELECT count(*), string_agg(pl.seat, ', ') FILTER (WHERE o.id IS NULL) INTO n, bad
    FROM _ca_0527_plan pl
    LEFT JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'ID' AND o.title = pl.title
    LEFT JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label
   WHERE dd.id IS NOT NULL;
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0527 P1: only % of 20 offices are the ID seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records, and is the
  -- office's only open term; no term on the office starts on or after the day the outgoing term closes.
  SELECT count(*) INTO n FROM _ca_0527_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id AND o2t.term_end IS NULL) = 1
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms o3t WHERE o3t.office_id = pl.office_id AND o3t.term_start >= pl.close_on);
  IF n <> 20 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0527_plan pl
     WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NOT DISTINCT FROM pl.old_start);
    RAISE EXCEPTION 'CA_0527 P2: only % of 20 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another open or later term exists on its office)');
  END IF;

  -- P3: new people are new (uuid unused, no active namesake); reused people are the outgoing holder of another
  -- seat in this plan, and hold nothing else.
  SELECT count(*) INTO n FROM _ca_0527_plan pl
   WHERE pl.is_new AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last));
  IF n <> 19 THEN RAISE EXCEPTION 'CA_0527 P3: only % of 19 new people are unused uuids with no active namesake', n; END IF;
  SELECT count(*) INTO n FROM _ca_0527_plan pl
   WHERE NOT pl.is_new
     AND EXISTS (SELECT 1 FROM _ca_0527_plan pr WHERE pr.old_pid = pl.new_pid AND pr.office_id <> pl.office_id)
     AND (SELECT count(*) FROM essentials.office_terms ot WHERE ot.politician_id = pl.new_pid
            AND (ot.term_end IS NULL OR ot.term_end >= pl.term_start)) = 1;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0527 P3: only % of 1 chamber-movers are the outgoing holder of another plan seat and hold nothing else', n; END IF;

  -- P4: both chambers are whole before: every seat an office, every office held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ID' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 35 THEN RAISE EXCEPTION 'CA_0527 P4: ID Senate has % held seats before, expected 35', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ID' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 70 THEN RAISE EXCEPTION 'CA_0527 P4: ID House has % held seats before, expected 70', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0527_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0527_plan UNION SELECT new_pid FROM _ca_0527_plan;

-- @incumbency-decision: gated — closes 20 outgoing ID legislators' terms and opens 20 new ones; ID has no 2026 legislative race rows, so the scope is expected empty and the NOTICE says so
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0527_people);

-- House 9A: close Shirts at his own departure first (see header), so seat_officeholder finds no open predecessor.
UPDATE essentials.office_terms ot
   SET term_end = pl.close_on, how_ended = 'resigned', source = ot.source || ' | closed CA_0527: ' || pl.close_src
  FROM _ca_0527_plan pl
 WHERE pl.explicit_close AND ot.id = pl.old_term_id AND ot.term_end IS NULL;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0527_plan WHERE is_new ORDER BY seat;

SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, 'day', 'term_expired')
  FROM _ca_0527_plan pl ORDER BY pl.seat;

-- seat_officeholder writes nothing to the row it closes: mark it, so the closure is recoverable by slot.
UPDATE essentials.office_terms ot
   SET source = coalesce(ot.source, '') || ' | closed CA_0527: term ended ' || pl.close_on || '; ' || pl.new_full
                || ' holds the seat from ' || pl.term_start || ' (' || pl.how_started || ')'
  FROM _ca_0527_plan pl
 WHERE ot.id = pl.old_term_id AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0527: term ended%';

UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id IN (SELECT office_id FROM _ca_0527_plan) AND (is_vacant OR vacant_since IS NOT NULL);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0527_people;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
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
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- V1-V7: the end state.
DO $$
DECLARE n int; bad text; dr record; b record;
BEGIN
  -- V1: every plan office has exactly one current holder: the incoming member, from the planned day.
  SELECT count(*) INTO n FROM _ca_0527_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 20 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0527_plan pl
     WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0527 V1: only % of 20 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends on its planned day, with how_ended set and the slot in its source.
  SELECT count(*) INTO n FROM _ca_0527_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE ot.term_end = pl.close_on AND ot.how_ended = CASE WHEN pl.explicit_close THEN 'resigned' ELSE 'term_expired' END
     AND ot.source LIKE '%| closed CA_0527: term ended%';
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0527 V2: only % of 20 outgoing terms end on their planned day', n; END IF;

  -- V3: exactly 20 terms carry the slot as their own source, each with the planned start and how_started.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0527_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = 'day';
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0527 V3: % new terms match the plan, expected 20', n; END IF;

  -- V4: both chambers whole after, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ID' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND och.politician_id IS NOT NULL;
  IF n <> 105 THEN RAISE EXCEPTION 'CA_0527 V4: ID Legislature has % held seats after, expected 105', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'ID' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 105 THEN RAISE EXCEPTION 'CA_0527 V4: % distinct people hold the 105 ID seats: someone holds two', n; END IF;

  -- V5: no outgoing member who did not move still holds any current seat; each mover holds exactly one.
  SELECT count(*) INTO n FROM _ca_0527_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid
   WHERE NOT EXISTS (SELECT 1 FROM _ca_0527_plan pm WHERE pm.new_pid = pl.old_pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0527 V5: % outgoing members still hold a current seat', n; END IF;
  SELECT count(*) INTO n FROM _ca_0527_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.new_pid
   WHERE NOT pl.is_new;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0527 V5: chamber-movers hold % current seats, expected 1', n; END IF;

  -- V6: drift is unchanged (every office here already had a term), and no plan office is flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0527_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged THEN
    RAISE EXCEPTION 'CA_0527 V6: drift % / % / % -> % / % / % (expected unchanged)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0527_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0527 V6: % plan offices still flagged vacant', n; END IF;

  -- V7: 19 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0527_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE pl.is_new AND p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 19 THEN RAISE EXCEPTION 'CA_0527 V7: % of 19 new people exist as planned', n; END IF;

  RAISE NOTICE 'CA_0527: 20 ID seats re-seated (19 new people, 1 chamber-movers); Senate 35 + House 70 all held; drift unchanged at % unflagged', dr.unflagged;
END $$;

-- V8 (ID): House 9A is empty from 2026-10-18 to 2026-11-12: no term covers those days.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0527_plan pl ON pl.office_id = ot.office_id
   WHERE pl.seat = 'lower-9A' AND daterange(ot.term_start, ot.term_end, '[]') && daterange(DATE '2026-10-18', DATE '2026-11-12', '[]');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0527 V8: % terms cover House 9A''s empty days 2026-10-18..2026-11-12', n; END IF;
END $$;

COMMIT;
