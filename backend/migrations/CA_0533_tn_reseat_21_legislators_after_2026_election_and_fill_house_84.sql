-- CA_0533 — Tennessee: re-seat the 21 legislative seats our seating still shows held by members who left on
-- 2026-11-03, and seat House 84, which we show empty.
--
-- Task 2.9 of the bill-history build-out (.planning/todos/2026-12-05-bill-history-26-p2-9-reseat-stale-legislators.md).
-- Closes issue #1768. The 2.1 service-history pilot (CA_0458, PR #1759) found 21 Tennessee members OFF-ROSTER and
-- House 84 empty in our data while the legislature lists a member. All 22 seats are fixed here.
--
-- WHY THE DATE IS 2026-11-03
--   Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from
--   the day of the general election" (text read 2026-12-05 from the Wikisource transcription of the 1870
--   Constitution as amended; the state's own copies refused scripted reads). The general election was 2026-11-03.
--   Each outgoing term ends 2026-11-02; each new term starts 2026-11-03.
--
-- WHO SITS — SOURCE, READ 2026-12-05
--   The General Assembly's member page for every seat, wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=
--   S1..S33, H1..H99 (132 pages, each over 200 KB), read by the reader in
--   backend/scripts/legislative-service-check-tn.py. Every seat was compared with our holder, by surname (the reader)
--   and then by given name: 110 agree, these 22 do not. The list is the same as issue #1768's (read 2026-12-03).
--   Each new member's page says "<chamber> member of the 115th General Assembly" and nothing earlier. So no one was
--   appointed to any of these seats during the 114th, and no outgoing member was replaced before election day.
--   A given-name control: the same check flags all 21 known-stale pairs (21 of 21), so its 0 on the 110 is a reading.
--   Timothy Hill (House 3) still sits; his page simply has no service line.
--
-- HOUSE 84: EMPTY SINCE 2026-09-01, NOW MATTHEW SZALAJ
--   Joe Towns Jr. left on 2026-08-31 (CC_0298 dated the vacancy 2026-09-01: vacant_since). We never held a term for
--   him on this office: it has no office_terms row at all, which is why it sits in offices_missing_terms (flagged).
--   Matthew Szalaj won the seat on 2026-11-03 (the House 84 page names him; "Incumbent resigned to become Shelby
--   County criminal court clerk. New member elected", Wikipedia's 2026 Tennessee House election page, used only as a
--   second source). This file seats him from 2026-11-03 and clears the vacancy flag. Towns' own term is not written
--   here (it is history, not seating). Drift: total and flagged each fall by 1; UNFLAGGED is unchanged.
--
-- SENATE 5: RANDY McNALLY, SPEAKER OF THE SENATE
--   The same clause keeps the Speaker "as Speaker ... until his successor is elected and qualified". That is the
--   Speaker role (Lieutenant Governor), which we do not model: we hold no Speaker or Lieutenant Governor office for
--   Tennessee (checked 2026-12-05). His SENATE seat is Jimmy Matlock's: the S5 page names Matlock. So his Senate 5
--   term closes like every other.
--
-- 🔴 HOUSE 45: BRIAN STEWART IS A NAMESAKE OF A SITTING OHIO MEMBER
--   Our active row e390a3f6-5739-4b4e-a2e4-cc74bb4caba6 "Brian Stewart" sits today in the Ohio House (District 12,
--   open term). Tennessee's Brian Stewart (H45 page: Hendersonville realtor, Sumner County Commissioner 2020-2022)
--   is a different person: no one holds seats in two legislatures. The name-duplicate guard would refuse him, so
--   this file switches it off for that one INSERT only (SET LOCAL essentials.allow_duplicate_name, as CC_0132 did),
--   and gate P3 allows the namesake only if it is that Ohio row, still holding an open Ohio seat.
--
-- THE SEATS (office -> outgoing member -> incoming member)
--   upper-5   43074439-98f3-4cd2-9acb-415f5eed6a12  Randy McNally              -> Jimmy Matlock
--   lower-1   b8041185-82a4-48bd-ba9e-3ec3b55f2f62  John Crawford              -> Jessica Means
--   lower-2   575282ff-327e-4d8f-b9da-35f2af0a4b58  Bud Hulsey                 -> Gary Stidham
--   lower-8   139fe344-99bf-41f0-94d1-488db0098ecc  Jerome Moon                -> Jordan Henderson
--   lower-11  a8aa0ead-77f8-4246-a9bf-0eb1224a4a9b  Jeremy Faison              -> Kenny Cody
--   lower-13  a80c64d8-30dd-4ace-bb4e-29e61d5a09ff  Robert Stevens             -> Brett Windrow
--   lower-18  81b01560-13db-47ca-9c28-ddf2b2398433  Elaine Davis               -> Bryan Goldberg
--   lower-31  b6f0223a-b5cb-44e7-b3cf-2124659d3e3b  Ron Travis                 -> Andy Swafford
--   lower-32  0bd603eb-f127-47e9-8bdf-6dad3d82e8e7  Monty Fritts               -> Jack Stockton
--   lower-34  72d35d93-4932-4e77-b611-c5b7d7ff8026  Tim Rudd                   -> Owen Farnsworth
--   lower-36  96e42bf7-ea48-4733-812b-252c6ffeea7c  Dennis Powers              -> Noah Smith
--   lower-45  6cb436b8-85ca-4c3a-893a-8283a9d30ce2  Johnny Garrett             -> Brian Stewart
--   lower-49  f4b26595-6e99-41e1-b188-3b1a7346abf4  Mike Sparks                -> Connie Casha
--   lower-59  45e5758b-f5e8-47f9-abbf-9b312845bf51  Caleb Hemmer               -> Mark Proctor
--   lower-75  2c1fb9d3-354f-42e6-8e56-87a619d0d900  Michael Lankford           -> Allie Phillips
--   lower-78  b10bcf46-ade3-49ac-b0f1-006dd366c1fa  Mary Littleton             -> Perry Keenan
--   lower-80  1376fbd0-5c29-4fe1-a323-4fffdb40cf84  Johnny Shaw                -> Andrea Bond Johnson
--   lower-81  7f8b3b0d-5df4-4341-b72a-bf4b08ee70d9  Debra Moody                -> Brett Giannini
--   lower-84  f83c9695-eb83-4ea8-81e6-e6e4e24a4559  (empty since 2026-09-01)   -> Matthew Szalaj
--   lower-93  42a29500-16ec-4704-a3c4-a0aa228092a2  T.J. Hardaway              -> John Bradley
--   lower-96  67b07464-b054-4be1-a5e4-aeba095ebc2b  Gabby Salinas              -> Telisa Franklin
--   lower-97  23370347-ea59-4381-8530-568f76510e8d  John Gillespie             -> Jesse Huseth
--
-- PEOPLE
--   22 new politician rows. Apart from Brian Stewart above, none of these first+last names is on any active row
--   (checked 2026-12-05). Andrea Bond Johnson is stored as first 'Andrea', last 'Johnson', full name as printed.
--   Jimmy Matlock is a returning legislator (earlier in the House) whom we never held.
--   ⚠ Open States (openstates/people) still lists the pre-election members, so the 22 have no Open States id yet;
--   their service rows are a follow-up 2.2 run once the weekly member-ids job matches them.
--
-- WHAT THIS FILE OVERWRITES
--   The 21 outgoing terms below, each read 2026-12-05 with term_end NULL and how_ended NULL. Each becomes term_end
--   2026-11-02, how_ended 'term_expired', and gets " | closed CA_0533: ..." appended to its source, so
--   `source LIKE '%| closed CA_0533: term ended%'` finds every row this file closed. House 84's offices row: is_vacant
--   true -> false, vacant_since 2026-09-01 -> NULL.
--   upper-5   term 94ea626d-ef29-4105-9c56-88acd84cce26  Randy McNally     term_start NULL (unknown)
--   lower-1   term 98d00c79-d92a-4476-b6f9-ef10cc5cac6a  John Crawford     term_start NULL (unknown)
--   lower-2   term 473f3b5c-ecd4-4a45-9e07-9dc670ea539f  Bud Hulsey        term_start NULL (unknown)
--   lower-8   term 5cd43cbe-d82d-48ec-9b73-7394d9553443  Jerome Moon       term_start NULL (unknown)
--   lower-11  term 9408c653-d654-47c9-940e-ae788278d3be  Jeremy Faison     term_start NULL (unknown)
--   lower-13  term 18960b31-bef8-4d01-82cc-13821aba4dc4  Robert Stevens    term_start NULL (unknown)
--   lower-18  term ff67628e-9812-4aac-9dbe-ce91abaf1b66  Elaine Davis      term_start NULL (unknown)
--   lower-31  term 3b939fac-2113-4179-acf3-10db175e9ef5  Ron Travis        term_start NULL (unknown)
--   lower-32  term eb13ad2c-7ec5-450c-b3a4-9d5f05680680  Monty Fritts      term_start NULL (unknown)
--   lower-34  term a82a5d0f-7cc3-47df-b225-0f8729f11a24  Tim Rudd          term_start NULL (unknown)
--   lower-36  term ccadec0c-8f28-4117-90e7-7acf28317e0e  Dennis Powers     term_start NULL (unknown)
--   lower-45  term e4498af2-cf60-46a4-bf09-571e2ec1b776  Johnny Garrett    term_start NULL (unknown)
--   lower-49  term 07a52ed2-67ae-42db-ae50-108556a14149  Mike Sparks       term_start NULL (unknown)
--   lower-59  term 854e8573-c06b-4d6c-b0c1-eb60dd087f85  Caleb Hemmer      term_start NULL (unknown)
--   lower-75  term 425b6ee7-e8e4-4953-bb60-d18f546e9aa1  Michael Lankford  term_start NULL (unknown)
--   lower-78  term af5c9e42-8b68-4fe7-85f1-500e197ae459  Mary Littleton    term_start NULL (unknown)
--   lower-80  term 60f9b865-e7ab-4920-8d37-08463a4ca515  Johnny Shaw       term_start NULL (unknown)
--   lower-81  term 6da4947f-93f7-496a-889b-abbcfb790fe7  Debra Moody       term_start NULL (unknown)
--   lower-93  term ba73d503-9e2d-4647-9ed5-d0854fd87a30  T.J. Hardaway     term_start NULL (unknown)
--   lower-96  term bd13f626-246d-4256-b593-2517b45dc314  Gabby Salinas     term_start NULL (unknown)
--   lower-97  term fa8c04c2-0617-4730-9ecd-21565de71ce3  John Gillespie    term_start NULL (unknown)
--
-- CONTROLS
--   * The seat count after equals the chamber size (Senate 33, House 99), every seat held, nobody in two seats.
--     Before: Senate 33, House 98 (House 84 empty).
--   * Three seats checked by hand on the member's page: H1 Jessica Means, H45 Brian Stewart, H84 Matthew Szalaj.
--   * Drift (offices_missing_terms): unflagged unchanged; flagged and total down by 1 (House 84).
--   * 17 controls, each a rolled-back dry run with one tamper, each failing on its own gate's message: P1, P2
--     (outgoing term; House 84's state), P3 (unplanned namesake; the Ohio namesake no longer sitting), P4 (Senate),
--     V1, V2, V3, V4, V5, V6 (drift; vacancy flag), V7, V8 (House 84 term count; the Ohio namesake after), and the
--     incumbency guard (its 1 race row's stored flag flipped after the snapshot). Not reached on their own: P1's
--     plan-row count, P4's House half (same shape as the Senate half), and V8's empty-days check, which any
--     tamper reaching it trips V8's term count first. The guard's scope holds 1 race row (Monty Fritts, 2026-08-06
--     Governor primary, lost; is_incumbent false), which this file does not change.

BEGIN;

CREATE TEMP TABLE _ca_0533_plan (
  office_id uuid PRIMARY KEY, seat text, district_type text, label text, title text,
  old_term_id uuid, old_pid uuid, old_name text, old_start date,
  new_pid uuid NOT NULL, new_full text, new_first text, new_last text,
  is_fill boolean NOT NULL, namesake_ok uuid,
  term_start date NOT NULL, how_started text, close_on date, src text NOT NULL,
  CHECK (is_fill = (old_term_id IS NULL) AND is_fill = (close_on IS NULL) AND is_fill = (old_pid IS NULL))
) ON COMMIT DROP;
INSERT INTO _ca_0533_plan VALUES
  ('43074439-98f3-4cd2-9acb-415f5eed6a12'::uuid, 'upper-5', 'STATE_UPPER', 'State Senate District 5', 'Senator', '94ea626d-ef29-4105-9c56-88acd84cce26'::uuid, 'f1c1e147-193c-49cc-9b89-16956adb964c'::uuid, 'Randy McNally', NULL, '9ef9df8f-1270-5ee8-b7a2-c8776382c84e'::uuid, 'Jimmy Matlock', 'Jimmy', 'Matlock', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=S5 (wapp.capitol.tn.gov, read 2026-12-05): "Senator Jimmy Matlock", District 5, "Senate member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('b8041185-82a4-48bd-ba9e-3ec3b55f2f62'::uuid, 'lower-1', 'STATE_LOWER', 'State House District 1', 'Representative', '98d00c79-d92a-4476-b6f9-ef10cc5cac6a'::uuid, '00851f7f-d940-4c22-82f9-377f6ea092fa'::uuid, 'John Crawford', NULL, 'e6dd6eae-3c26-589d-a546-983c72048dc7'::uuid, 'Jessica Means', 'Jessica', 'Means', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H1 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Jessica Means", District 1, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('575282ff-327e-4d8f-b9da-35f2af0a4b58'::uuid, 'lower-2', 'STATE_LOWER', 'State House District 2', 'Representative', '473f3b5c-ecd4-4a45-9e07-9dc670ea539f'::uuid, 'b8ec6fca-3fe7-4f7f-b8ef-7b09db3aa664'::uuid, 'Bud Hulsey', NULL, '95bc8707-b07f-57bb-8496-7d2037ecd805'::uuid, 'Gary Stidham', 'Gary', 'Stidham', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H2 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Gary Stidham", District 2, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('139fe344-99bf-41f0-94d1-488db0098ecc'::uuid, 'lower-8', 'STATE_LOWER', 'State House District 8', 'Representative', '5cd43cbe-d82d-48ec-9b73-7394d9553443'::uuid, '9ee15ead-f2bc-47dd-b5f0-1f913f8a80f3'::uuid, 'Jerome Moon', NULL, '2ea2e0a0-e627-5bcf-a758-6624f244617c'::uuid, 'Jordan Henderson', 'Jordan', 'Henderson', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H8 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Jordan Henderson", District 8, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('a8aa0ead-77f8-4246-a9bf-0eb1224a4a9b'::uuid, 'lower-11', 'STATE_LOWER', 'State House District 11', 'Representative', '9408c653-d654-47c9-940e-ae788278d3be'::uuid, '7f7ec834-b9d7-4ccd-aedb-56dfaab6ea28'::uuid, 'Jeremy Faison', NULL, '2b8153b0-da36-5d93-9e87-6c2d03d0a031'::uuid, 'Kenny Cody', 'Kenny', 'Cody', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H11 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Kenny Cody", District 11, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('a80c64d8-30dd-4ace-bb4e-29e61d5a09ff'::uuid, 'lower-13', 'STATE_LOWER', 'State House District 13', 'Representative', '18960b31-bef8-4d01-82cc-13821aba4dc4'::uuid, '248e7885-1ca4-4304-874e-e5adc291216a'::uuid, 'Robert Stevens', NULL, 'd794272f-47b4-55b6-a303-5164d259b29e'::uuid, 'Brett Windrow', 'Brett', 'Windrow', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H13 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Brett Windrow", District 13, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('81b01560-13db-47ca-9c28-ddf2b2398433'::uuid, 'lower-18', 'STATE_LOWER', 'State House District 18', 'Representative', 'ff67628e-9812-4aac-9dbe-ce91abaf1b66'::uuid, 'eccfd8bb-0acb-42d4-a372-f06701cbb0ea'::uuid, 'Elaine Davis', NULL, '6266c985-1534-5fd4-862a-98befe5df397'::uuid, 'Bryan Goldberg', 'Bryan', 'Goldberg', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H18 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Bryan Goldberg", District 18, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('b6f0223a-b5cb-44e7-b3cf-2124659d3e3b'::uuid, 'lower-31', 'STATE_LOWER', 'State House District 31', 'Representative', '3b939fac-2113-4179-acf3-10db175e9ef5'::uuid, '3042e374-ca51-4650-aa9b-c3dec53d5876'::uuid, 'Ron Travis', NULL, '75044d5d-8957-5117-9313-d12dd18abc69'::uuid, 'Andy Swafford', 'Andy', 'Swafford', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H31 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Andy Swafford", District 31, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('0bd603eb-f127-47e9-8bdf-6dad3d82e8e7'::uuid, 'lower-32', 'STATE_LOWER', 'State House District 32', 'Representative', 'eb13ad2c-7ec5-450c-b3a4-9d5f05680680'::uuid, '9cff8f78-ffde-4821-91e7-6d14fb093ecc'::uuid, 'Monty Fritts', NULL, 'cf2ead1c-22d1-5255-ad3e-9d5dbd332b66'::uuid, 'Jack Stockton', 'Jack', 'Stockton', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H32 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Jack Stockton", District 32, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('72d35d93-4932-4e77-b611-c5b7d7ff8026'::uuid, 'lower-34', 'STATE_LOWER', 'State House District 34', 'Representative', 'a82a5d0f-7cc3-47df-b225-0f8729f11a24'::uuid, '03d66202-6a28-4bd6-a689-475cdd0b9520'::uuid, 'Tim Rudd', NULL, 'e9563d61-c677-5514-aee9-fddbe7af7e73'::uuid, 'Owen Farnsworth', 'Owen', 'Farnsworth', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H34 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Owen Farnsworth", District 34, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('96e42bf7-ea48-4733-812b-252c6ffeea7c'::uuid, 'lower-36', 'STATE_LOWER', 'State House District 36', 'Representative', 'ccadec0c-8f28-4117-90e7-7acf28317e0e'::uuid, 'fa7182a1-54a2-473a-979f-3ee5574b2f52'::uuid, 'Dennis Powers', NULL, '42fbdf79-5a47-570f-9cc5-c9d2f9120c92'::uuid, 'Noah Smith', 'Noah', 'Smith', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H36 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Noah Smith", District 36, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('6cb436b8-85ca-4c3a-893a-8283a9d30ce2'::uuid, 'lower-45', 'STATE_LOWER', 'State House District 45', 'Representative', 'e4498af2-cf60-46a4-bf09-571e2ec1b776'::uuid, '34266501-a4d8-4d2c-83c6-ee49335cf0b9'::uuid, 'Johnny Garrett', NULL, 'e2f34db9-3c0c-5582-86e4-13b3f86095e0'::uuid, 'Brian Stewart', 'Brian', 'Stewart', false, 'e390a3f6-5739-4b4e-a2e4-cc74bb4caba6'::uuid, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H45 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Brian Stewart", District 45, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('f4b26595-6e99-41e1-b188-3b1a7346abf4'::uuid, 'lower-49', 'STATE_LOWER', 'State House District 49', 'Representative', '07a52ed2-67ae-42db-ae50-108556a14149'::uuid, 'bbb3d2b1-0c0c-4f08-a76e-b742da13e612'::uuid, 'Mike Sparks', NULL, '21c4ed79-34a9-5809-b780-149ddabfeb1f'::uuid, 'Connie Casha', 'Connie', 'Casha', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H49 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Connie Casha", District 49, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('45e5758b-f5e8-47f9-abbf-9b312845bf51'::uuid, 'lower-59', 'STATE_LOWER', 'State House District 59', 'Representative', '854e8573-c06b-4d6c-b0c1-eb60dd087f85'::uuid, 'b4c5da13-3088-4510-bf9b-f14d467d3038'::uuid, 'Caleb Hemmer', NULL, '1bc4b66d-b6f7-534e-bfce-59a7b2f2a841'::uuid, 'Mark Proctor', 'Mark', 'Proctor', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H59 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Mark Proctor", District 59, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('2c1fb9d3-354f-42e6-8e56-87a619d0d900'::uuid, 'lower-75', 'STATE_LOWER', 'State House District 75', 'Representative', '425b6ee7-e8e4-4953-bb60-d18f546e9aa1'::uuid, '030bcf80-e59a-485c-b80e-bf2fb8f45416'::uuid, 'Michael Lankford', NULL, 'e5457dd7-f236-57df-9ae2-9f57e4324298'::uuid, 'Allie Phillips', 'Allie', 'Phillips', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H75 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Allie Phillips", District 75, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('b10bcf46-ade3-49ac-b0f1-006dd366c1fa'::uuid, 'lower-78', 'STATE_LOWER', 'State House District 78', 'Representative', 'af5c9e42-8b68-4fe7-85f1-500e197ae459'::uuid, 'eaf18ec7-04b7-4780-8996-69c6dd0c1223'::uuid, 'Mary Littleton', NULL, '24df4659-4772-541f-9b5d-4fd45b54956b'::uuid, 'Perry Keenan', 'Perry', 'Keenan', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H78 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Perry Keenan", District 78, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('1376fbd0-5c29-4fe1-a323-4fffdb40cf84'::uuid, 'lower-80', 'STATE_LOWER', 'State House District 80', 'Representative', '60f9b865-e7ab-4920-8d37-08463a4ca515'::uuid, '0589cb0e-688a-417e-8201-59f1298a99e3'::uuid, 'Johnny Shaw', NULL, '2a529101-10ae-5480-86ef-f9c5b270532b'::uuid, 'Andrea Bond Johnson', 'Andrea', 'Johnson', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H80 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Andrea Bond Johnson", District 80, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('7f8b3b0d-5df4-4341-b72a-bf4b08ee70d9'::uuid, 'lower-81', 'STATE_LOWER', 'State House District 81', 'Representative', '6da4947f-93f7-496a-889b-abbcfb790fe7'::uuid, '5fbea991-5a0d-4695-9b78-06700eb9ff3f'::uuid, 'Debra Moody', NULL, '01378fe3-94f4-58bd-aef7-a364be0c631e'::uuid, 'Brett Giannini', 'Brett', 'Giannini', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H81 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Brett Giannini", District 81, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('f83c9695-eb83-4ea8-81e6-e6e4e24a4559'::uuid, 'lower-84', 'STATE_LOWER', 'State House District 84', 'Representative', NULL, NULL, NULL, NULL, '3a09d919-1320-503e-80a7-8af8ec877397'::uuid, 'Matthew Szalaj', 'Matthew', 'Szalaj', true, NULL, DATE '2026-11-03', 'elected', NULL,
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H84 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Matthew Szalaj", District 84, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('42a29500-16ec-4704-a3c4-a0aa228092a2'::uuid, 'lower-93', 'STATE_LOWER', 'State House District 93', 'Representative', 'ba73d503-9e2d-4647-9ed5-d0854fd87a30'::uuid, '55510246-f47a-44c0-a0e4-11314ae6543a'::uuid, 'T.J. Hardaway', NULL, 'f7aab724-ea20-5eaf-9f4a-6b34aac116b5'::uuid, 'John Bradley', 'John', 'Bradley', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H93 (wapp.capitol.tn.gov, read 2026-12-05): "Representative John Bradley", District 93, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('67b07464-b054-4be1-a5e4-aeba095ebc2b'::uuid, 'lower-96', 'STATE_LOWER', 'State House District 96', 'Representative', 'bd13f626-246d-4256-b593-2517b45dc314'::uuid, '6a3786b3-c3c9-4603-a425-b906ab2715eb'::uuid, 'Gabby Salinas', NULL, 'df0a475b-58d8-5aff-b0be-9c300f4b4756'::uuid, 'Telisa Franklin', 'Telisa', 'Franklin', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H96 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Telisa Franklin", District 96, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533'),
  ('23370347-ea59-4381-8530-568f76510e8d'::uuid, 'lower-97', 'STATE_LOWER', 'State House District 97', 'Representative', 'fa8c04c2-0617-4730-9ecd-21565de71ce3'::uuid, 'e3eba41c-2ccf-4566-85c9-888ca97dbb14'::uuid, 'John Gillespie', NULL, '1e0892c1-2fea-5dee-b183-9b47f3150f52'::uuid, 'Jesse Huseth', 'Jesse', 'Huseth', false, NULL, DATE '2026-11-03', 'elected', DATE '2026-11-02',
   'Tennessee General Assembly member page https://wapp.capitol.tn.gov/apps/legislatorinfo/member.aspx?district=H97 (wapp.capitol.tn.gov, read 2026-12-05): "Representative Jesse Huseth", District 97, "House member of the 115th General Assembly". Elected 2026-11-03; term began on general-election day (Tenn. Const. art. II, sec. 3: "Representatives shall hold office for two years and Senators for four years from the day of the general election"). CA_0533');

CREATE TEMP TABLE _ca_0533_drift ON COMMIT DROP AS
SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged
  FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;

-- P1-P4: the world is what the header says, before anything is written.
DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM _ca_0533_plan;
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0533 P1: plan has % rows, expected 22', n; END IF;

  -- P1: every pinned office is the seat the plan names.
  SELECT count(*) INTO n
    FROM _ca_0533_plan pl
    JOIN essentials.offices o ON o.id = pl.office_id AND upper(o.representing_state) = 'TN' AND o.title = pl.title
    JOIN essentials.districts dd ON dd.id = o.district_id AND dd.district_type = pl.district_type AND dd.label = pl.label;
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0533 P1: only % of 22 offices are the TN seats the plan names', n; END IF;

  -- P2: each outgoing term is open, held by the outgoing member, with the start the header records, and is the
  -- office's only open term; no term on the office starts on or after the day the outgoing term closes.
  SELECT count(*) INTO n FROM _ca_0533_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE NOT pl.is_fill AND ot.office_id = pl.office_id AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL
     AND ot.term_start IS NOT DISTINCT FROM pl.old_start
     AND (SELECT count(*) FROM essentials.office_terms o2t WHERE o2t.office_id = pl.office_id AND o2t.term_end IS NULL) = 1
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms o3t WHERE o3t.office_id = pl.office_id AND o3t.term_start >= pl.close_on);
  IF n <> 21 THEN
    SELECT string_agg(pl.seat || ' ' || pl.old_name, ', ') INTO bad FROM _ca_0533_plan pl
     WHERE NOT pl.is_fill AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.id = pl.old_term_id AND ot.office_id = pl.office_id
                         AND ot.politician_id = pl.old_pid AND ot.term_end IS NULL AND ot.term_start IS NOT DISTINCT FROM pl.old_start);
    RAISE EXCEPTION 'CA_0533 P2: only % of 21 outgoing terms match the header (seat, member, open, start; or another term on the office): %', n, coalesce(bad, '(each term matches; another open or later term exists on its office)');
  END IF;
  -- P2 (fill): House 84 has no term at all, is flagged vacant since 2026-09-01, and is in offices_missing_terms.
  SELECT count(*) INTO n FROM _ca_0533_plan pl JOIN essentials.offices o ON o.id = pl.office_id
   WHERE pl.is_fill AND o.is_vacant AND o.vacant_since::date = DATE '2026-09-01'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms ot WHERE ot.office_id = pl.office_id)
     AND EXISTS (SELECT 1 FROM essentials.offices_missing_terms m WHERE m.office_id = pl.office_id);
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0533 P2: House 84 is not the empty, flagged, termless seat the header describes (% match)', n; END IF;

  -- P3: new people are new: uuid unused, and no active namesake, except a namesake the plan names, which must be
  -- that row and must still hold an open seat in another state (House 45: the Ohio Brian Stewart).
  SELECT count(*) INTO n FROM _ca_0533_plan pl
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = pl.new_pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.is_active
                       AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last)
                       AND p.id IS DISTINCT FROM pl.namesake_ok);
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0533 P3: only % of 22 new people are unused uuids with no unplanned active namesake', n; END IF;
  SELECT count(*) INTO n FROM _ca_0533_plan pl JOIN essentials.politicians p ON p.id = pl.namesake_ok
   WHERE p.is_active AND lower(btrim(p.first_name)) = lower(pl.new_first) AND lower(btrim(p.last_name)) = lower(pl.new_last)
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
                  WHERE och.politician_id = p.id AND upper(o.representing_state) <> 'TN');
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0533 P3: the House 45 namesake is not an active Brian Stewart holding a seat outside TN (% rows)', n; END IF;

  -- P4: before, the Senate is whole and the House has every seat but 84 held.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TN' AND dd.district_type = 'STATE_UPPER' AND och.politician_id IS NOT NULL;
  IF n <> 33 THEN RAISE EXCEPTION 'CA_0533 P4: TN Senate has % held seats before, expected 33', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TN' AND dd.district_type = 'STATE_LOWER' AND och.politician_id IS NOT NULL;
  IF n <> 98 THEN RAISE EXCEPTION 'CA_0533 P4: TN House has % held seats before, expected 98', n; END IF;
END $$;

-- Everyone whose office_terms this file writes: the outgoing and the incoming members.
CREATE TEMP TABLE _ca_0533_people ON COMMIT DROP AS
SELECT old_pid AS politician_id FROM _ca_0533_plan WHERE old_pid IS NOT NULL UNION SELECT new_pid FROM _ca_0533_plan;

-- @incumbency-decision: gated — closes 21 outgoing TN legislators' terms and opens 22 new ones; the one race row in scope (Fritts, 2026 Governor primary) is not on a seat this file writes, and the guard checks it stays as it was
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
   AND rc.politician_id IN (SELECT politician_id FROM _ca_0533_people);

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0533_plan WHERE namesake_ok IS NULL ORDER BY seat;

-- House 45 only: a different person from the sitting Ohio namesake (see header). The guard is off for this one statement.
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT new_pid, new_full, new_first, new_last, true, src, 'manual' FROM _ca_0533_plan WHERE namesake_ok IS NOT NULL;
SET LOCAL essentials.allow_duplicate_name = 'off';

SELECT pl.seat, essentials.seat_officeholder(pl.office_id, pl.new_pid, pl.term_start, pl.src, pl.how_started, 'day', 'term_expired')
  FROM _ca_0533_plan pl ORDER BY pl.seat;

-- seat_officeholder writes nothing to the row it closes: mark it, so the closure is recoverable by slot.
UPDATE essentials.office_terms ot
   SET source = coalesce(ot.source, '') || ' | closed CA_0533: term ended ' || pl.close_on || '; ' || pl.new_full
                || ' holds the seat from ' || pl.term_start || ' (' || pl.how_started || ')'
  FROM _ca_0533_plan pl
 WHERE NOT pl.is_fill AND ot.id = pl.old_term_id AND coalesce(ot.source, '') NOT LIKE '%| closed CA_0533: term ended%';

UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id IN (SELECT office_id FROM _ca_0533_plan) AND (is_vacant OR vacant_since IS NOT NULL);

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM _ca_0533_people;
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

-- V1-V8: the end state.
DO $$
DECLARE n int; bad text; dr record; b record;
BEGIN
  -- V1: every plan office has exactly one current holder: the incoming member, from the planned day.
  SELECT count(*) INTO n FROM _ca_0533_plan pl
   WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = ARRAY[pl.new_pid]
     AND (SELECT och.term_start FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) = pl.term_start;
  IF n <> 22 THEN
    SELECT string_agg(pl.seat, ', ') INTO bad FROM _ca_0533_plan pl
     WHERE (SELECT array_agg(och.politician_id) FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id) IS DISTINCT FROM ARRAY[pl.new_pid];
    RAISE EXCEPTION 'CA_0533 V1: only % of 22 offices name their incoming member from the planned day (wrong: %)', n, bad;
  END IF;

  -- V2: every outgoing term ends on 2026-11-02, how_ended term_expired, with the slot in its source.
  SELECT count(*) INTO n FROM _ca_0533_plan pl JOIN essentials.office_terms ot ON ot.id = pl.old_term_id
   WHERE NOT pl.is_fill AND ot.term_end = pl.close_on AND ot.how_ended = 'term_expired'
     AND ot.source LIKE '%| closed CA_0533: term ended%';
  IF n <> 21 THEN RAISE EXCEPTION 'CA_0533 V2: only % of 21 outgoing terms end on their planned day', n; END IF;

  -- V3: exactly 22 terms carry the plan source, each with the planned start and how_started.
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0533_plan pl ON pl.office_id = ot.office_id
   WHERE ot.source = pl.src AND ot.politician_id = pl.new_pid AND ot.term_start = pl.term_start
     AND ot.how_started = pl.how_started AND ot.term_end IS NULL AND ot.start_precision = 'day';
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0533 V3: % new terms match the plan, expected 22', n; END IF;

  -- V4: both chambers whole after, and nobody holds two seats in them.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TN' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND och.politician_id IS NOT NULL;
  IF n <> 132 THEN RAISE EXCEPTION 'CA_0533 V4: TN Legislature has % held seats after, expected 132', n; END IF;
  SELECT count(DISTINCT och.politician_id) INTO n FROM essentials.offices o JOIN essentials.districts dd ON dd.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE upper(o.representing_state) = 'TN' AND dd.district_type IN ('STATE_UPPER', 'STATE_LOWER');
  IF n <> 132 THEN RAISE EXCEPTION 'CA_0533 V4: % distinct people hold the 132 TN seats: someone holds two', n; END IF;

  -- V5: no outgoing member still holds any current seat.
  SELECT count(*) INTO n FROM _ca_0533_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.old_pid;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0533 V5: % outgoing members still hold a current seat', n; END IF;

  -- V6: drift: unflagged unchanged; flagged down by exactly the 1 filled seat; no plan office flagged vacant.
  SELECT count(*) total, count(*) FILTER (WHERE o.is_vacant) flagged, count(*) FILTER (WHERE NOT o.is_vacant) unflagged INTO dr
    FROM essentials.offices_missing_terms m JOIN essentials.offices o ON o.id = m.office_id;
  SELECT * INTO b FROM _ca_0533_drift;
  IF dr.unflagged <> b.unflagged OR dr.flagged <> b.flagged - 1 THEN
    RAISE EXCEPTION 'CA_0533 V6: drift % / % / % -> % / % / % (expected unflagged unchanged, flagged -1)', b.total, b.flagged, b.unflagged, dr.total, dr.flagged, dr.unflagged;
  END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE id IN (SELECT office_id FROM _ca_0533_plan) AND (is_vacant OR vacant_since IS NOT NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0533 V6: % plan offices still flagged vacant', n; END IF;

  -- V7: 22 new people exist, active, named as planned.
  SELECT count(*) INTO n FROM _ca_0533_plan pl JOIN essentials.politicians p ON p.id = pl.new_pid
   WHERE p.is_active AND p.full_name = pl.new_full AND p.first_name = pl.new_first AND p.last_name = pl.new_last;
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0533 V7: % of 22 new people exist as planned', n; END IF;

  -- V8: House 84 holds exactly one term (Szalaj's), so nothing covers its empty days 2026-09-01..2026-11-02,
  -- and the Ohio Brian Stewart still holds his Ohio seat (the namesake insert touched no one else).
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0533_plan pl ON pl.office_id = ot.office_id WHERE pl.is_fill;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0533 V8: House 84 holds % terms, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms ot JOIN _ca_0533_plan pl ON pl.office_id = ot.office_id
   WHERE pl.is_fill AND daterange(ot.term_start, ot.term_end, '[]') && daterange(DATE '2026-09-01', DATE '2026-11-02', '[]');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0533 V8: % terms cover House 84''s empty days 2026-09-01..2026-11-02', n; END IF;
  SELECT count(*) INTO n FROM _ca_0533_plan pl JOIN essentials.office_current_holder och ON och.politician_id = pl.namesake_ok
    JOIN essentials.offices o ON o.id = och.office_id WHERE upper(o.representing_state) <> 'TN';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0533 V8: the Ohio Brian Stewart holds % seats outside TN after, expected 1', n; END IF;

  RAISE NOTICE 'CA_0533: 21 TN seats re-seated and House 84 filled (22 new people); Senate 33 + House 99 all held; drift unflagged unchanged at %', dr.unflagged;
END $$;

COMMIT;
