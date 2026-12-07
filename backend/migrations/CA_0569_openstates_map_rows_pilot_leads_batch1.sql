-- CA_0569_openstates_map_rows_pilot_leads_batch1.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-06.
--
-- =============================================================================
-- CA_0569: 35 manual Open States person ids for pilot-state legislators (bill-history task ID-8, step 2, batch 1)
-- =============================================================================
-- WHY: ADR 0009 (docs/adr/0009-person-id-standard.md): a state legislator's primary outside id is the Open States
-- person id, and only 'seat', 'id_crosswalk' and 'manual' rows in essentials.legislative_politician_id_map may attach
-- votes. Since ID-5 (PR #1818) Stage 5's idmap.tsv is generated from those rows only, so an Open States record that
-- carries an `ocd-person` id the map lacks is a lead in .planning/research/bill-history/id8/step1-fixed/<st>/
-- idmap-leads-<st>.tsv and its votes are not on file. Task card:
-- .planning/todos/2026-12-05-bill-history-26-id8-clear-pilot-id-leads.md.
--
-- WHY THE SEAT MATCH (src/lib/memberIdSync.ts) MISSED THESE. It reads only people who hold a seat today
-- (office_current_holder) and the first sync ran 2026-11-19 (CA_0402). Measured 2026-12-06 with
-- `sync-member-ids.ts --states nv` (dry run): 61 of 61 Nevada holders matched, 0 new rows. So:
--   - Nevada's 13 left office at the 2026-11-03 election (terms closed 2026-11-03, successors seated from
--     2026-11-04; none is on the Nevada Legislature's .../Assembly/Current or .../Senate/Current list). They never
--     held a seat while the sync ran. OH Swearingen left 2026-10-04: the same cause. Not a seat-data gap.
--   - MD 34A seats two Johnsons; the sync refuses a family name shared within a seat, by design.
--   - The rest are a member's second Open States person (Open States made one per chamber or per spell of service):
--     the sync pairs a seat with ONE person, the current one.
--
-- CHECK: every row below was checked against the legislature's own member list or member page for NAME, CHAMBER
-- and YEARS (read 2026-12-06), against the Open States record's own memberships and roll calls (2026-11 Open States
-- dump extract, .planning/research/legiscan-cache/openstates/extracts/2026-11/<st>). For a second Open States person,
-- the member's seat-matched record was compared too. Not in this file (decided in the leads files): KS Mike
-- Thompson HD-33 (namesake of Sen. Mike Thompson: refused); MN Paul T. Anderson (Senate 44 to 2021; our Paul
-- Anderson, LRL 15301, has sat only in the House since 2009: a namesake, refused); SD "Tom Hansen" and "Tad Perry"
-- (those Open States ids are men who sat 2009-2012; the 2019-2020 House votes Open States hung on them are Jon
-- Hansen's and Carl Perry's, the only Hansen and Perry on the SD lists then; refused as map rows, the votes go to
-- step 3); UT Trevor Lee and MS Bo Brown, Juan Barnett, Price Wallace (stale seats: vacate, no id); HI 6, KS
-- Goddard/Woodard/Ryckman, ME Farrin/Lawrence/Bernard/Foley/Dana (not yet checked against an official page).
--
-- ROWS (state, Open States record name [chamber and years of the record] -> our politician; id; official source):
--   NV Shea Backus [NV Assembly 37 (Open States record: Assembly 37, 2019-2020)] -> politician 06693066-c852-424f-b3f5-925edee51743
--       ocd-person/9c694eea-ad2d-4678-99c4-1ebba457a857
--       SOURCE: Nevada Legislature member lists, Assembly 80th (2019) and 82nd (2023), 83rd (2025): "Backus, Shea M." District No. 37 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/80th2019 ; .../82nd2023 ; .../83rd2025. Same person as her seat-matched record (Open States duplicate).
--   NV Richard Daly [NV Assembly 31 (Open States record: Assembly 31, 2011-2014)] -> politician 0e80946b-8f57-43b7-af44-3c1c8469a51c
--       ocd-person/7e1c5e59-cf07-416e-a1d7-a6fd34762671
--       SOURCE: Nevada Legislature member page https://www.leg.state.nv.us/App/Legislator/A/Assembly/77th2013/31 : "Assemblyman Skip Daly", District 31, "Nevada Assembly, 2011-2014"; its photo is the Open States record's (Session/77th2013/legislators/Assembly/Images/Daly.jpg) and it links "Assemblyman-Richard-Skip-Daly". Senate 13 in 82nd/83rd lists (.../Senate/82nd2023, .../83rd2025).
--   NV Melissa Hardy [NV Assembly 22 (votes 2023, 2025)] -> politician 02fa5b8b-2be7-4c5c-ae0b-ae01963625d1
--       ocd-person/5cafbfaf-3066-4080-9754-b53f337ba4ba
--       SOURCE: Nevada Legislature Assembly lists 80th2019-83rd2025: "Hardy, Melissa R." No. 22 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 (and 80th2019, 81st2021, 82nd2023). Not on .../Assembly/Current (left 2026-11-03).
--   NV Sandra Jauregui [NV Assembly 41 (votes 2017, 2023, 2025)] -> politician 8f397d8b-57a2-4055-88a2-78db14f45b20
--       ocd-person/25e09131-39e3-4c58-96b0-6c1ac9e74b19
--       SOURCE: Nevada Legislature Assembly lists 79th2017-83rd2025: "Jauregui, Sandra" No. 41 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 (and 79th2017, 80th2019, 81st2021, 82nd2023). Not on .../Assembly/Current.
--   NV Daniele Monroe-Moreno [NV Assembly 1 (votes 2017, 2023, 2025)] -> politician 690253bf-2c57-443b-a6b2-8c769e0885a3
--       ocd-person/b266a1bc-d8f5-472c-ba8d-e98e0d904ee3
--       SOURCE: Nevada Legislature Assembly lists 79th2017-83rd2025: "Monroe-Moreno, Daniele" No. 1 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 (and 79th2017-82nd2023). Not on .../Assembly/Current.
--   NV Howard Watts [NV Assembly 15 (votes 2023, 2025)] -> politician efadbe7a-0b07-42bb-912d-c2a3021e06d6
--       ocd-person/b88fd854-c97b-4908-a554-583b93bca5c4
--       SOURCE: Nevada Legislature Assembly lists 80th2019-83rd2025: "Watts, Howard" No. 15 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 (and 80th2019-82nd2023). Not on .../Assembly/Current.
--   NV Steve Yeager [NV Assembly 9 (votes 2017, 2023, 2025)] -> politician e8f4c5c0-d18a-408d-9fff-ee2620a0d23d
--       ocd-person/4caae060-1c91-4d9d-a8f9-83d74c7d0f58
--       SOURCE: Nevada Legislature Assembly lists 79th2017-83rd2025: "Yeager, Steve" No. 9 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 (and 79th2017-82nd2023). Not on .../Assembly/Current.
--   NV Heidi Kasama [NV Assembly 2 (votes 2023, 2025)] -> politician 49dc6a5b-4275-48e6-8f11-5e4156b8199e
--       ocd-person/61389b89-1169-49b3-a17b-c904f2111b4e
--       SOURCE: Nevada Legislature Assembly lists 81st2021-83rd2025: "Kasama, Heidi" No. 2 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 (and 81st2021, 82nd2023). Not on .../Assembly/Current.
--   NV P.K. O'Neill [NV Assembly 40] -> politician ab67908f-6a01-4c39-a3b6-cfdd9d6a6af2
--       ocd-person/a964be66-bd32-48ab-b6c4-9ede22177328
--       SOURCE: Nevada Legislature Assembly lists 81st2021-83rd2025: "O'Neill, PK" No. 40 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 (and 81st2021, 82nd2023). Not on .../Assembly/Current.
--   NV Brian Hibbetts [NV Assembly 13 (votes 2023, 2025)] -> politician 55370ca6-5c1a-4ab4-9a75-3ee266ec3d53
--       ocd-person/20c9828b-8026-440a-9328-0c2cbcbad016
--       SOURCE: Nevada Legislature Assembly lists 82nd2023-83rd2025: "Hibbetts, Brian" No. 13 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 (and 82nd2023). Not on .../Assembly/Current.
--   NV Jeff Stone [NV Senate 20 (votes 2023, 2025)] -> politician 4255a155-7197-40b7-918a-b32ed4d489c4
--       ocd-person/00ad1837-b472-4ce8-872d-e1eac1c1c6db
--       SOURCE: Nevada Legislature Senate lists 82nd2023-83rd2025: "Stone, Jeff" No. 20 - https://www.leg.state.nv.us/App/Legislator/A/Senate/83rd2025 (and 82nd2023). Not on .../Senate/Current.
--   NV Lisa Cole [NV Assembly 4 (votes 2025)] -> politician b9f1ab35-5fb3-4177-80c2-29fd388b77a9
--       ocd-person/1707682b-c409-4d5e-9a2d-9505180de66c
--       SOURCE: Nevada Legislature Assembly list 83rd2025: "Cole, Lisa K." No. 4 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 . Not on .../Assembly/Current.
--   NV Joe Dalia [NV Assembly 29 (votes 2025)] -> politician 0b6f16de-e072-415a-837f-bf3c75caccbd
--       ocd-person/282757f9-1693-4ac5-bd98-4315543cd61a
--       SOURCE: Nevada Legislature Assembly list 83rd2025: "Dalia, Joe" No. 29 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 . Not on .../Assembly/Current.
--   NV Rebecca Edgeworth [NV Assembly 35 (votes 2025)] -> politician 6a42f3ff-5ac8-40ff-a0ea-9b18e626c9aa
--       ocd-person/0460d67c-f5e3-4ff8-82c3-27caabeff9a2
--       SOURCE: Nevada Legislature Assembly list 83rd2025: "Edgeworth, Rebecca" No. 35 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 . Not on .../Assembly/Current.
--   NV Tanya Flanagan [NV Assembly 7 (votes 2025)] -> politician 16be39b7-c646-4656-b20c-7f6e038e97ac
--       ocd-person/1af6f404-0dfc-424a-b6df-227f45782504
--       SOURCE: Nevada Legislature Assembly list 83rd2025: "Flanagan, Tanya P." No. 7 - https://www.leg.state.nv.us/App/Legislator/A/Assembly/83rd2025 . Not on .../Assembly/Current.
--   MD C. Anthony Muse [MD Senate 26 (votes 2017-2018)] -> politician 47823046-7dea-4a4f-a11b-0c5890539891
--       ocd-person/00a52108-5ec2-41ab-ae51-380b4ea73ffc
--       SOURCE: Maryland General Assembly member page https://mgaleg.maryland.gov/mgawebsite/Members/Details/muse01 : Senator C. Anthony Muse, District 26, "Member of the Senate 2007-2019", "Member of the Senate since January 11, 2023". Same person as his seat-matched record (Open States duplicate).
--   MD Steve Johnson [MD House 34A (votes 2019-2026)] -> politician dbb1c600-c87b-449c-bd3b-1c236287c00f
--       ocd-person/8733ef57-5d09-47f2-9a16-d96cdc43485b
--       SOURCE: Maryland General Assembly member page https://mgaleg.maryland.gov/mgawebsite/Members/Details/johnson01 : Delegate Steve Johnson, District 34A, "Member of the House since January 9, 2019"; the record's photo is .../images/johnson01.jpg and its start is 2019-01-09.
--   MD Andre Johnson [MD House 34A (votes 2024-2026)] -> politician b592e432-6411-48b3-bca3-d5596d0d81e9
--       ocd-person/ecb19095-2750-4bef-bb87-1f646818a9b1
--       SOURCE: Maryland General Assembly member page https://mgaleg.maryland.gov/mgawebsite/Members/Details/johnson02 : Delegate Andre V. Johnson, Jr., District 34A, "Member of the House of Delegates since January 11, 2023"; the record's start is 2023-01-11 (Steve Johnson's record starts 2019-01-09).
--   CO Tony Exum, Sr. [CO House 17 (votes 2021-2022)] -> politician 92fbd4c0-34a6-4561-8916-fb56f5096ad0
--       ocd-person/a7c5f656-26d8-4ad1-bef4-24bb2d667964
--       SOURCE: Colorado General Assembly: member page https://leg.colorado.gov/legislators/tony-exum (Senator, District 11) carries his sessions 2017-2026 including SJR22-013, whose page https://leg.colorado.gov/bills/sjr22-013 lists "Rep. T. Exum" (2022).
--   CO Tom Sullivan [CO House 37 (votes 2021-2022)] -> politician 0b23c3d0-9e80-4643-b7ce-8726f8a07e7e
--       ocd-person/7a09a2fa-0249-4751-8dd1-caa100395438
--       SOURCE: Colorado General Assembly: member page https://leg.colorado.gov/legislators/tom-sullivan (Senator, District 27) carries his sessions 2019-2026 including SJR22-013, whose page https://leg.colorado.gov/bills/sjr22-013 lists "Rep. T. Sullivan" (2022).
--   MN Brad Tabke [MN House 55A (votes 2019-2020)] -> politician cdcc38fe-555e-456f-9511-85f4cf7283e3
--       ocd-person/769f1153-4288-413a-91e6-49d38a3e7c57
--       SOURCE: Minnesota Legislative Reference Library https://www.lrl.mn.gov/legdb/fulldetail?ID=15523 (his mn-lrl id in the map): "House 2019-2020 (District 55A); House 2023-Present (District 54A)".
--   MN Alice Mann [MN House 56B (votes 2019-2020)] -> politician 6fb577f3-ac0b-4faa-9685-d4a0485e4860
--       ocd-person/00ac39dc-6cee-4f9b-b740-e513bb485122
--       SOURCE: Minnesota Legislative Reference Library https://www.lrl.mn.gov/legdb/fulldetail?ID=15525 (her mn-lrl id in the map): "House 2019-2020 (District 56B); Senate 2023-2026 (District 50)".
--   MN Erin Maye Quade [MN House 57A (2017-2018)] -> politician a9f089f1-c5a5-4cf6-908b-b9898a078fe7
--       ocd-person/a2fd4c77-446a-4c9f-be08-f634dd3ea40b
--       SOURCE: Minnesota Legislative Reference Library https://www.lrl.mn.gov/legdb/fulldetail?ID=15473 (her mn-lrl id in the map): "House 2017-2018 (District 57A); Senate 2023-Present (District 56)".
--   SD Kyle Schoenfish [SD House 19 (votes 2018-2019; 2020 Senate)] -> politician e80c2c4a-3f78-4cdd-901f-58abe4bf7fda
--       ocd-person/38a7ca91-fc3b-4ddf-94e4-eef20bc3bb79
--       SOURCE: South Dakota Legislature member lists https://sdlegislature.gov/api/SessionMembers/Session/32 (2018), /36 (2019): House District 19; /43 (2020) onward: Senate District 19 - one PersonId (306) throughout.
--   SD Larry P Zikmund [SD House 14 (votes 2018-2020)] -> politician 3bd6b5be-33a9-4951-8472-2dcc6ed005ce
--       ocd-person/03967a9a-09b3-47d7-8779-af2539cc2642
--       SOURCE: South Dakota Legislature member lists https://sdlegislature.gov/api/SessionMembers/Session/32, /36, /43 (2018-2020): House District 14; /44 (2021) onward: Senate District 14 - one PersonId (342) throughout.
--   OR Jeffrey Helfrich [OR House 52 (votes 2018)] -> politician 701f0236-5ca7-4bfa-ab71-8c22bcc5ff8c
--       ocd-person/cdb56021-b4c7-4d0c-bf5b-96e8cb373d5d
--       SOURCE: Oregon Legislature https://api.oregonlegislature.gov/odata/odataservice.svc/LegislativeSessions('2018R1')/Legislators : "Rep Helfrich", Jeffrey Helfrich, House, District 52; the same entry in LegislativeSessions('2023R1').
--   ND Daniel Johnston [ND House 24 (votes 2017)] -> politician 80fb8f00-c674-4311-8bc0-e911643d959e
--       ocd-person/3611514f-a35d-4376-8254-6ee356780f92
--       SOURCE: North Dakota Legislative Branch biography https://www.ndlegis.gov/biography/daniel-johnston : "House 2017-2020; since 2025"; 65th Assembly list https://www.ndlegis.gov/assembly/65-2017/regular/members/members-by-district : Representative Daniel Johnston, District 24.
--   OH Al Landis [OH House 98 (votes 2017-2018)] -> politician b6354968-a682-4206-a07f-2a688857c155
--       ocd-person/2ddf0efa-75c0-45ea-a1ed-9cdf2a47a4bb
--       SOURCE: Ohio Legislature member lists https://search-prod.lis.state.oh.us/api/v2/general_assembly_132/legislators/ : Al Landis, House 98 (rep_landis_al_1); 135th/136th: Senate 31 (sen_landis_al_1). Ohio Senate biography https://ohiosenate.gov/members/al-landis/biography : "serve 4 terms in the Ohio House".
--   OH Mark J. Romanchuk [OH House 2 (votes 2017-2020)] -> politician f9fce068-9763-4bf8-9355-d4aeb9077439
--       ocd-person/257a1a5f-8888-49e4-a652-69db47e75832
--       SOURCE: Ohio Legislature member lists https://search-prod.lis.state.oh.us/api/v2/general_assembly_132/legislators/ and _133: Mark J. Romanchuk, House 2; 134th-136th: Senate 22. Ohio Senate biography https://ohiosenate.gov/members/mark-romanchuk/biography : "previously served four terms in the Ohio House of Representatives".
--   OH D.J. Swearingen [OH House 89 (votes 2019-2026)] -> politician 02656871-02da-4743-8dc0-57198298a805
--       ocd-person/cb2ddd04-e5b0-4c96-b217-d02b732eb896
--       SOURCE: Ohio Legislature member lists https://search-prod.lis.state.oh.us/api/v2/general_assembly_133/legislators/ through _136: D. J. Swearingen, House 89 (rep_swearingen_douglas_1). Left office 2026-10-04 (our term end), before the first member-id sync.
--   ME Craig V. Hickman [ME House 81 (to 2020)] -> politician 838be693-3b76-413d-a37a-f1da2f3f1286
--       ocd-person/cc3ffedc-3778-4236-a52e-51e275447a65
--       SOURCE: Maine Legislature senator page https://legislature.maine.gov/district14 : Sen. Craig Hickman, "Legislative Service: Senate 130-133; House 126-129" (House 2012-2020).
--   ME Henry L. Ingwersen [ME House 10 (to 2020)] -> politician d03913a3-a9d8-44f8-a8af-e07786e1ef2e
--       ocd-person/aed7cc61-d92e-44c2-a017-b3e6f71457bb
--       SOURCE: Maine Legislature senator page https://legislature.maine.gov/district32 : Sen. Henry Ingwersen, "Legislative Service: Senate 131-133; House 129" (House 2018-2020).
--   ME William R. Tuell [ME House 139 (votes 2021-2022)] -> politician e6155a4a-4fcf-4195-85c1-509f5d4c016d
--       ocd-person/647494fc-97d7-4ffc-b869-803cfa511655
--       SOURCE: Maine House committee member lists https://legislature.maine.gov/house/Committees/CommitteeMembersHouse?Legislature=129 and ?Legislature=130 : "William R. Tuell R East Machias"; the record's photo is the House profile his seat-matched record uses (MemberProfiles/359c0f24-...).
--   ME Nathan J. Wadsworth [ME House 70 (votes 2021-2022)] -> politician 7e248174-dd02-4fc2-8995-943206641385
--       ocd-person/b1501164-edd8-47ee-a2d2-df80cf8e9356
--       SOURCE: Maine House committee member lists https://legislature.maine.gov/house/Committees/CommitteeMembersHouse?Legislature=128 , 129, 130 : "Nathan J. Wadsworth R Hiram"; the record's photo is the House profile his seat-matched record uses (MemberProfiles/2925429e-...).
--   ME Matthew W. Moonen [ME House 38 (to 2020)] -> politician 0705d7cf-7e28-4543-9852-298bcafe4e66
--       ocd-person/57a39d04-c62e-4659-834a-c13647200743
--       SOURCE: Maine House committee member lists https://legislature.maine.gov/house/Committees/CommitteeMembersHouse?Legislature=128 and 129 : "Matt Moonen D Portland" (and 132).
--
-- WHAT THIS DOES: inserts the 35 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD
--   VALUES: none; every listed id is unheld before the run). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — 35 rows, 35 distinct ids, every politician exists, no listed id held by anyone (or, on a re-run, held
--   by the listed politician through this file). POST — every listed row is present, 'manual', with this file's tag
--   in source; exactly 35 map rows carry the tag.
--
-- DRY RUN: node scripts/dry-run-migration.mjs migrations/CA_0569_openstates_map_rows_pilot_leads_batch1.sql
-- Dry run on prod 2026-12-06: INSERT 35 (list), INSERT 35 (map), gate OK (46 manual openstates rows after), rolled
--   back. Gate controls on tampered copies, each watched failing: Hardy's id swapped for Backus's seat-matched id ->
--   PRE "id already held"; the INSERT made to skip Stone's row -> POST "listed row missing: NV Jeff Stone".
-- APPLIED: 2026-12-06 on production (apply-migration-file.mjs), on a yes from Chris Andrews. INSERT 35, gate OK.
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0569_rows (
  pid uuid NOT NULL, ocd text NOT NULL PRIMARY KEY, state text NOT NULL, record_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO ca0569_rows (pid, ocd, state, record_name) VALUES
  ('06693066-c852-424f-b3f5-925edee51743', 'ocd-person/9c694eea-ad2d-4678-99c4-1ebba457a857', 'NV', 'Shea Backus'),
  ('0e80946b-8f57-43b7-af44-3c1c8469a51c', 'ocd-person/7e1c5e59-cf07-416e-a1d7-a6fd34762671', 'NV', 'Richard Daly'),
  ('02fa5b8b-2be7-4c5c-ae0b-ae01963625d1', 'ocd-person/5cafbfaf-3066-4080-9754-b53f337ba4ba', 'NV', 'Melissa Hardy'),
  ('8f397d8b-57a2-4055-88a2-78db14f45b20', 'ocd-person/25e09131-39e3-4c58-96b0-6c1ac9e74b19', 'NV', 'Sandra Jauregui'),
  ('690253bf-2c57-443b-a6b2-8c769e0885a3', 'ocd-person/b266a1bc-d8f5-472c-ba8d-e98e0d904ee3', 'NV', 'Daniele Monroe-Moreno'),
  ('efadbe7a-0b07-42bb-912d-c2a3021e06d6', 'ocd-person/b88fd854-c97b-4908-a554-583b93bca5c4', 'NV', 'Howard Watts'),
  ('e8f4c5c0-d18a-408d-9fff-ee2620a0d23d', 'ocd-person/4caae060-1c91-4d9d-a8f9-83d74c7d0f58', 'NV', 'Steve Yeager'),
  ('49dc6a5b-4275-48e6-8f11-5e4156b8199e', 'ocd-person/61389b89-1169-49b3-a17b-c904f2111b4e', 'NV', 'Heidi Kasama'),
  ('ab67908f-6a01-4c39-a3b6-cfdd9d6a6af2', 'ocd-person/a964be66-bd32-48ab-b6c4-9ede22177328', 'NV', 'P.K. O''Neill'),
  ('55370ca6-5c1a-4ab4-9a75-3ee266ec3d53', 'ocd-person/20c9828b-8026-440a-9328-0c2cbcbad016', 'NV', 'Brian Hibbetts'),
  ('4255a155-7197-40b7-918a-b32ed4d489c4', 'ocd-person/00ad1837-b472-4ce8-872d-e1eac1c1c6db', 'NV', 'Jeff Stone'),
  ('b9f1ab35-5fb3-4177-80c2-29fd388b77a9', 'ocd-person/1707682b-c409-4d5e-9a2d-9505180de66c', 'NV', 'Lisa Cole'),
  ('0b6f16de-e072-415a-837f-bf3c75caccbd', 'ocd-person/282757f9-1693-4ac5-bd98-4315543cd61a', 'NV', 'Joe Dalia'),
  ('6a42f3ff-5ac8-40ff-a0ea-9b18e626c9aa', 'ocd-person/0460d67c-f5e3-4ff8-82c3-27caabeff9a2', 'NV', 'Rebecca Edgeworth'),
  ('16be39b7-c646-4656-b20c-7f6e038e97ac', 'ocd-person/1af6f404-0dfc-424a-b6df-227f45782504', 'NV', 'Tanya Flanagan'),
  ('47823046-7dea-4a4f-a11b-0c5890539891', 'ocd-person/00a52108-5ec2-41ab-ae51-380b4ea73ffc', 'MD', 'C. Anthony Muse'),
  ('dbb1c600-c87b-449c-bd3b-1c236287c00f', 'ocd-person/8733ef57-5d09-47f2-9a16-d96cdc43485b', 'MD', 'Steve Johnson'),
  ('b592e432-6411-48b3-bca3-d5596d0d81e9', 'ocd-person/ecb19095-2750-4bef-bb87-1f646818a9b1', 'MD', 'Andre Johnson'),
  ('92fbd4c0-34a6-4561-8916-fb56f5096ad0', 'ocd-person/a7c5f656-26d8-4ad1-bef4-24bb2d667964', 'CO', 'Tony Exum, Sr.'),
  ('0b23c3d0-9e80-4643-b7ce-8726f8a07e7e', 'ocd-person/7a09a2fa-0249-4751-8dd1-caa100395438', 'CO', 'Tom Sullivan'),
  ('cdcc38fe-555e-456f-9511-85f4cf7283e3', 'ocd-person/769f1153-4288-413a-91e6-49d38a3e7c57', 'MN', 'Brad Tabke'),
  ('6fb577f3-ac0b-4faa-9685-d4a0485e4860', 'ocd-person/00ac39dc-6cee-4f9b-b740-e513bb485122', 'MN', 'Alice Mann'),
  ('a9f089f1-c5a5-4cf6-908b-b9898a078fe7', 'ocd-person/a2fd4c77-446a-4c9f-be08-f634dd3ea40b', 'MN', 'Erin Maye Quade'),
  ('e80c2c4a-3f78-4cdd-901f-58abe4bf7fda', 'ocd-person/38a7ca91-fc3b-4ddf-94e4-eef20bc3bb79', 'SD', 'Kyle Schoenfish'),
  ('3bd6b5be-33a9-4951-8472-2dcc6ed005ce', 'ocd-person/03967a9a-09b3-47d7-8779-af2539cc2642', 'SD', 'Larry P Zikmund'),
  ('701f0236-5ca7-4bfa-ab71-8c22bcc5ff8c', 'ocd-person/cdb56021-b4c7-4d0c-bf5b-96e8cb373d5d', 'OR', 'Jeffrey Helfrich'),
  ('80fb8f00-c674-4311-8bc0-e911643d959e', 'ocd-person/3611514f-a35d-4376-8254-6ee356780f92', 'ND', 'Daniel Johnston'),
  ('b6354968-a682-4206-a07f-2a688857c155', 'ocd-person/2ddf0efa-75c0-45ea-a1ed-9cdf2a47a4bb', 'OH', 'Al Landis'),
  ('f9fce068-9763-4bf8-9355-d4aeb9077439', 'ocd-person/257a1a5f-8888-49e4-a652-69db47e75832', 'OH', 'Mark J. Romanchuk'),
  ('02656871-02da-4743-8dc0-57198298a805', 'ocd-person/cb2ddd04-e5b0-4c96-b217-d02b732eb896', 'OH', 'D.J. Swearingen'),
  ('838be693-3b76-413d-a37a-f1da2f3f1286', 'ocd-person/cc3ffedc-3778-4236-a52e-51e275447a65', 'ME', 'Craig V. Hickman'),
  ('d03913a3-a9d8-44f8-a8af-e07786e1ef2e', 'ocd-person/aed7cc61-d92e-44c2-a017-b3e6f71457bb', 'ME', 'Henry L. Ingwersen'),
  ('e6155a4a-4fcf-4195-85c1-509f5d4c016d', 'ocd-person/647494fc-97d7-4ffc-b869-803cfa511655', 'ME', 'William R. Tuell'),
  ('7e248174-dd02-4fc2-8995-943206641385', 'ocd-person/b1501164-edd8-47ee-a2d2-df80cf8e9356', 'ME', 'Nathan J. Wadsworth'),
  ('0705d7cf-7e28-4543-9852-298bcafe4e66', 'ocd-person/57a39d04-c62e-4659-834a-c13647200743', 'ME', 'Matthew W. Moonen');

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM ca0569_rows;
  IF v_n <> 35 THEN RAISE EXCEPTION 'CA_0569 PRE: list holds % rows, expected 35', v_n; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0569_rows r WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0569 PRE: politician missing: %', v_bad; END IF;

  SELECT string_agg(r.state || ' ' || r.record_name || ' ' || r.ocd || ' held by ' || m.politician_id || ' (' || m.match_method || ')', '; ')
    INTO v_bad
    FROM ca0569_rows r JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'openstates' AND m.id_value = r.ocd
   WHERE NOT (m.politician_id = r.pid AND m.match_method = 'manual' AND m.source LIKE '%(CA_0569)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0569 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT r.pid, 'openstates', r.ocd, 'manual',
       'manual: ' || r.state || ' Open States record "' || r.record_name || '" checked 2026-12-06 against the legislature''s own member list (name, chamber, years; source per row in the migration header); bill-history ID-8 step 2 (CA_0569)',
       now()
  FROM ca0569_rows r
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT string_agg(r.state || ' ' || r.record_name, ', ') INTO v_bad
    FROM ca0569_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.id_value = r.ocd
                        AND m.match_method = 'manual' AND m.source LIKE '%(CA_0569)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0569 POST: listed row missing: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0569)';
  IF v_n <> 35 THEN RAISE EXCEPTION 'CA_0569 POST: % map rows carry the CA_0569 tag, expected 35', v_n; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE id_type = 'openstates' AND match_method = 'manual';
  RAISE NOTICE 'CA_0569 OK: 35 manual Open States rows in place; % manual openstates rows in the map', v_n;
END $$;

COMMIT;
