-- CC_0554 — merge 40 duplicate person rows into the sitting Indiana legislators they duplicate. Indiana legislature deep seed.
--
-- WHY. The September Indiana repair (IN-2, CC_0101–CC_0104) left one debt unpaid. The discovery sweep of
-- 2026-05-22 (scripts/discover-indiana-candidates.ts, source 'indiana_discovery') created a person row for
-- every Indiana campaign committee it found, and for many sitting legislators that made a SECOND row beside
-- the one that holds the seat. CC_0101 deactivated those rows, CC_0102 moved their committee links to the
-- seated row, CC_0103/CC_0104 deleted their placeholder offices — and the empty person rows stayed. A name
-- search can still find them, and every future matcher has to step around them. This file merges them.
--
-- WHO. 40 pairs, each a sitting member of the Indiana General Assembly (the current holder of a
-- STATE_LOWER or STATE_UPPER seat in Indiana) and an INACTIVE 'indiana_discovery' row for the same person.
-- Candidates were proposed by three readers — scripts/lib/person-key.mjs name keys; a 3-letter first-name
-- prefix + surname (Randy/Randall, Zach/Zachary, Doug/Douglas, Robb/Robert); and CC_0102's reviewed list
-- itself (J.D./John Prescott, Jake/Jacob Teshka, Mike/Miguel Andrade, the double surnames) — and NO PAIR IS
-- DECIDED BY A READER. Each enters only with evidence of identity:
--   REVIEWED (36)  in CC_0102's hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12:
--                 55 same, 13 different, 1 unsure), which already moved each one's committee link to the
--                 seated row. That review is the identity ruling; this file only finishes it.
--   COMMITTEE (4)  the duplicate still holds one candidate-committee link whose committee name names the
--                 seated member (Bob Heaton, Tony Isa, Blake Johnson, Michael Crider). The matcher behind
--                 CC_0102 never proposed these four, so they were never reviewed and their links never moved.
--                 The link moves here, with a provenance line appended to its notes.
-- Each pair's evidence is written into essentials.politician_merges.evidence below, per row.
-- Plan and the script that built it: data/seed-in-legislature-2026/dedupe/ (build-plan.mjs, plan.json).
--
-- WHAT EACH RETIRED ROW HOLDS, measured 2026-11-28: 0 rows in office_terms, race_candidates,
-- politician_images, politician_contacts, politician_name_aliases, politician_answers, evidence_items and
-- politician_context; 0 politician_sources rows except the 4 committee links above. The preconditions
-- re-assert all of it. politician_id_bridge is not readable by ev_api; its FK would stop the delete, so a
-- row there aborts the file rather than passing silently.
--
-- WHAT IT WRITES. Per pair: append the retired name to the seated row's alternate_names (so a search for
-- "Matthew Lehman" still finds Matt Lehman), record the merge in essentials.politician_merges, delete the
-- retired row. Moves the 4 committee links. Touches no seat, term, race, photo or stance.
-- 🔴 PRIOR VALUES. alternate_names on all 40 seated rows: 0 NULL, 40 '{}' (empty) — measured
-- 2026-11-28. The 4 moved links pointed at the retired rows named in politician_merges.retired_id; their notes
-- are appended to, never replaced. The deleted rows are recorded by id and name in politician_merges.
--
-- NOT DONE. The other reviewed pairs whose seated member no longer sits (e.g. Shane Lindauer, Brad Barrett) and
-- the non-legislators in CC_0102's list (Braun, Rokita, Spartz, Rush, Massa…) are outside this file's scope.
--
-- PAIRS (seat, seated member <- retired duplicate, basis):
--   HD-2   Earl Harris              <- Earl Lynn Harris       REVIEWED
--   HD-7   Jake Teshka              <- Jacob Teshka           REVIEWED
--   HD-9   Randy Novak              <- Randall Novak          REVIEWED
--   HD-10  Chuck Moseley            <- Charles Moseley        REVIEWED
--   HD-11  Mike Aylesworth          <- Michael Aylesworth     REVIEWED
--   HD-12  Mike Andrade             <- Miguel Andrade         REVIEWED
--   HD-13  Matt Commons             <- Matthew Commons        REVIEWED
--   HD-20  Jim Pressel              <- James Pressel          REVIEWED
--   HD-26  Chris Campbell           <- Christine Campbell     REVIEWED
--   HD-32  Victoria Garcia Wilburn  <- Victoria Wilburn       REVIEWED
--   HD-33  J.D. Prescott            <- John Prescott          REVIEWED
--   HD-46  Bob Heaton               <- Robert Heaton          COMMITTEE
--   HD-47  Robb Greene              <- Robert Greene          REVIEWED
--   HD-48  Doug Miller              <- Douglas Miller         REVIEWED
--   HD-51  Tony Isa                 <- Anthony Isa            COMMITTEE
--   HD-52  Ben Smaltz               <- Benjamin Smaltz        REVIEWED
--   HD-64  Matt Hostettler          <- Matthew Hostettler     REVIEWED
--   HD-65  Chris D May              <- Christopher May        REVIEWED
--   HD-66  Zach Payne               <- Zachary Payne          REVIEWED
--   HD-69  Jim Lucas                <- James Lucas            REVIEWED
--   HD-71  Wendy Dant Chesser       <- Wendy Chesser          REVIEWED
--   HD-74  Steve Bartels            <- Stephen Bartels        REVIEWED
--   HD-77  Alex Burton              <- Alexander Burton       REVIEWED
--   HD-79  Matt Lehman              <- Matthew Lehman         REVIEWED
--   HD-83  Chris Judy               <- Christopher Judy       REVIEWED
--   HD-89  Mitch Gore               <- Mitchell Gore          REVIEWED
--   HD-96  Gregory W Porter         <- Gregory Porter         REVIEWED
--   HD-99  Vanessa J Summers        <- Vanessa Summers        REVIEWED
--   HD-100 Robert B Johnson         <- Blake Johnson          COMMITTEE
--   SD-5   Ed Charbonneau           <- Edward Charbonneau     REVIEWED
--   SD-25  Mike Gaskill             <- Michael Gaskill        REVIEWED
--   SD-27  Jeff Raatz               <- Jeffrey Raatz          REVIEWED
--   SD-28  Michael Crider           <- Michael Crider`        COMMITTEE
--   SD-33  Greg Taylor              <- Gregory Taylor         REVIEWED
--   SD-34  La Keisha Jackson        <- La Jackson             REVIEWED
--   SD-37  Rodric D Bray            <- Rodric Bray            REVIEWED
--   SD-38  Greg Goode               <- Gregory Goode          REVIEWED
--   SD-43  Randy Maxwell            <- Randall Maxwell        REVIEWED
--   SD-44  Eric A Koch              <- Eric Koch              REVIEWED
--   SD-45  Chris Garten             <- Christopher Garten     REVIEWED
--
-- STATUS: APPLIED to prod 2026-11-28. Dry run OK; tamper controls: skipping one alternate name fired the alternate_names gate,
--   skipping one delete fired the retired-rows gate. check:duplicate-people OK after apply. 🔴 APPLIED: do not regenerate this file.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0554_in_legislature_merge_discovery_duplicates.sql

BEGIN;

CREATE TEMP TABLE cc_0554_plan (retired_id uuid PRIMARY KEY, canonical_id uuid NOT NULL, retired_name text NOT NULL,
  canonical_name text NOT NULL, seat text NOT NULL, basis text NOT NULL, evidence text NOT NULL) ON COMMIT DROP;
INSERT INTO cc_0554_plan VALUES
  ('3717269d-4976-486c-b4db-78cb44e049c1'::uuid, '7c19c055-65b3-4ab0-b93e-f10e06036974'::uuid, 'Earl Lynn Harris', 'Earl Harris', 'HD-2', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Earl Lynn Harris" and "Earl Harris" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Earl L. Harris Jr." (indiana 6768). Earl Harris holds Indiana House District 2.'),
  ('8339f52f-6e06-417e-9048-5913b114942c'::uuid, '6ab10a36-52d6-4d7a-b039-60416eb5fd3f'::uuid, 'Jacob Teshka', 'Jake Teshka', 'HD-7', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Jacob Teshka" and "Jake Teshka" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Jake Teshka" (indiana 7330). Jake Teshka holds Indiana House District 7.'),
  ('5a5a854e-6cdb-4ffe-b648-c8c049f7a845'::uuid, '7d57b1de-6690-44fe-a995-e430a3f7748e'::uuid, 'Randall Novak', 'Randy Novak', 'HD-9', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Randall Novak" and "Randy Novak" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Randy Novak" (indiana 8110). Randy Novak holds Indiana House District 9.'),
  ('84f52a70-9c9e-4425-b6cc-4805d1af5585'::uuid, 'bda78cce-1711-433e-bdc3-83aa364c1fd2'::uuid, 'Charles Moseley', 'Chuck Moseley', 'HD-10', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Charles Moseley" and "Chuck Moseley" one person and moved the candidate-committee link to the seated row; that committee is "Citizens for Chuck Committee" (indiana 5575). Chuck Moseley holds Indiana House District 10.'),
  ('844bbee0-d817-4318-b869-459cc44c022b'::uuid, '36b039a6-2224-4b73-90b4-2de142d16183'::uuid, 'Michael Aylesworth', 'Mike Aylesworth', 'HD-11', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Michael Aylesworth" and "Mike Aylesworth" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Michael Aylesworth" (indiana 6606). Mike Aylesworth holds Indiana House District 11.'),
  ('021908fb-3b25-4668-99dd-926b3878b736'::uuid, '4a12bdcb-e722-426e-b2e7-338acac23f40'::uuid, 'Miguel Andrade', 'Mike Andrade', 'HD-12', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Miguel Andrade" and "Mike Andrade" one person and moved the candidate-committee link to the seated row; that committee is "Citizens For Mike Andrade" (indiana 7356). Mike Andrade holds Indiana House District 12.'),
  ('c5bc4cd1-7f27-4c03-bae7-780420e5969b'::uuid, 'e469d4ca-dcc0-4e2a-8cd2-d8e7bed54a3b'::uuid, 'Matthew Commons', 'Matt Commons', 'HD-13', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Matthew Commons" and "Matt Commons" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Matt Commons" (indiana 7795). Matt Commons holds Indiana House District 13.'),
  ('5f9aea18-9efd-442a-893a-901fbbdb84fa'::uuid, '9e2a7aa6-bc33-4c2d-91bb-71f766d49a2e'::uuid, 'James Pressel', 'Jim Pressel', 'HD-20', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "James Pressel" and "Jim Pressel" one person and moved the candidate-committee link to the seated row; that committee is "Friends of Jim Pressel" (indiana 6752). Jim Pressel holds Indiana House District 20.'),
  ('43319a92-44e2-4553-987f-2edb7850053e'::uuid, '1c1d4016-93b8-4a97-9166-077921868027'::uuid, 'Christine Campbell', 'Chris Campbell', 'HD-26', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Christine Campbell" and "Chris Campbell" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Campbell" (indiana 7182). Chris Campbell holds Indiana House District 26.'),
  ('3c7c825a-990d-4852-b1e9-54c842abee92'::uuid, '7c2a4bfe-f6e1-406f-ac8c-dfc849036a83'::uuid, 'Victoria Wilburn', 'Victoria Garcia Wilburn', 'HD-32', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Victoria Wilburn" and "Victoria Garcia Wilburn" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Victoria Garcia Wilburn" (indiana 7584). Victoria Garcia Wilburn holds Indiana House District 32.'),
  ('a0ddb3bf-2e09-44bd-adec-a5f6d68e6cb4'::uuid, 'a2bb7489-51a4-4498-be87-ef040eae4ccf'::uuid, 'John Prescott', 'J.D. Prescott', 'HD-33', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "John Prescott" and "J.D. Prescott" one person and moved the candidate-committee link to the seated row; that committee is "J.D. Prescott for State Representative" (indiana 7090). J.D. Prescott holds Indiana House District 33.'),
  ('8e445d53-962c-41c4-a09a-f127969b0392'::uuid, '77261f08-6172-4a58-a5d6-446c2b84a50e'::uuid, 'Robert Heaton', 'Bob Heaton', 'HD-46', 'COMMITTEE',
   'The duplicate''s only link is the Indiana candidate committee "Bob Heaton for State Representative Committee" (indiana 5579), auto-discovered from 2025 contribution data; it names the member who holds Indiana House District 46, Bob Heaton. The matcher behind CC_0102''s review never proposed this pair, so it was not reviewed then.'),
  ('fbdab212-fdce-4097-8267-42e29db8c754'::uuid, 'ca38dc89-dd3d-4a95-9f0f-9b5292a323e6'::uuid, 'Robert Greene', 'Robb Greene', 'HD-47', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Robert Greene" and "Robb Greene" one person and moved the candidate-committee link to the seated row; that committee is "RobbGreene.com" (indiana 7638). Robb Greene holds Indiana House District 47.'),
  ('b03fbb8c-6053-4e86-9729-9a23d35dfddc'::uuid, 'fcad2ac3-c7e5-49a7-8452-e7c951d3be87'::uuid, 'Douglas Miller', 'Doug Miller', 'HD-48', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Douglas Miller" and "Doug Miller" one person and moved the candidate-committee link to the seated row; that committee is "Miller for State Representative" (indiana 6549). Doug Miller holds Indiana House District 48.'),
  ('a84832d2-d922-4e0d-98e2-d95b979790e3'::uuid, 'c777bab7-48a7-4960-8a2e-bd840e62acc7'::uuid, 'Anthony Isa', 'Tony Isa', 'HD-51', 'COMMITTEE',
   'The duplicate''s only link is the Indiana candidate committee "Friends of Tony Isa" (indiana 7834), auto-discovered from 2025 contribution data; it names the member who holds Indiana House District 51, Tony Isa. The matcher behind CC_0102''s review never proposed this pair, so it was not reviewed then.'),
  ('03c3a107-8c08-4359-b9e1-83c977f098c5'::uuid, '7dad2d17-6a9d-49ec-9b5b-621b60f929d0'::uuid, 'Benjamin Smaltz', 'Ben Smaltz', 'HD-52', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Benjamin Smaltz" and "Ben Smaltz" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Ben Smaltz" (indiana 6461). Ben Smaltz holds Indiana House District 52.'),
  ('b4852f72-adf9-404e-a33e-c8773ef521ea'::uuid, 'b0862650-00c3-480e-9d92-745fdae38121'::uuid, 'Matthew Hostettler', 'Matt Hostettler', 'HD-64', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Matthew Hostettler" and "Matt Hostettler" one person and moved the candidate-committee link to the seated row; that committee is "Friends of Matt Hostettler" (indiana 7032). Matt Hostettler holds Indiana House District 64.'),
  ('5f39f8d5-a1d1-44e1-af5c-7abba4f6bf7d'::uuid, '8e050c00-d5d8-447a-8a50-3af1688c7aea'::uuid, 'Christopher May', 'Chris D May', 'HD-65', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Christopher May" and "Chris D May" one person and moved the candidate-committee link to the seated row; that committee is "Chris May for Indiana" (indiana 6806). Chris D May holds Indiana House District 65.'),
  ('2ad8823b-1b85-4b2b-88bb-00595836d9aa'::uuid, '2a4695f6-047a-46bb-82f4-c7360b97f203'::uuid, 'Zachary Payne', 'Zach Payne', 'HD-66', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Zachary Payne" and "Zach Payne" one person and moved the candidate-committee link to the seated row; that committee is "Friends of Zach Payne" (indiana 7361). Zach Payne holds Indiana House District 66.'),
  ('94ad7e9c-9184-4bf5-b573-90cd9f908529'::uuid, 'd758604c-9dd9-4a00-ac09-90713a7bc4be'::uuid, 'James Lucas', 'Jim Lucas', 'HD-69', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "James Lucas" and "Jim Lucas" one person and moved the candidate-committee link to the seated row; that committee is "Friends of Jim Lucas" (indiana 5914). Jim Lucas holds Indiana House District 69.'),
  ('80aa1796-9214-4f00-a773-3b8043c29c7e'::uuid, '96c44dcf-92c5-432f-bd5a-f8cf641ed432'::uuid, 'Wendy Chesser', 'Wendy Dant Chesser', 'HD-71', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Wendy Chesser" and "Wendy Dant Chesser" one person and moved the candidate-committee link to the seated row; that committee is "Friends of Wendy Dant Chesser" (indiana 7970). Wendy Dant Chesser holds Indiana House District 71.'),
  ('01753ecb-95e2-4ffe-867b-23643afcc9c6'::uuid, 'c94874d1-e92b-4b64-8c11-d0108d935583'::uuid, 'Stephen Bartels', 'Steve Bartels', 'HD-74', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Stephen Bartels" and "Steve Bartels" one person and moved the candidate-committee link to the seated row; that committee is "Friends of Stephen Bartels" (indiana 7043). Steve Bartels holds Indiana House District 74.'),
  ('1be52c83-c916-4774-8ebd-cfad8f3e7c43'::uuid, '3e91e841-173c-4b60-bff2-a53774334d6a'::uuid, 'Alexander Burton', 'Alex Burton', 'HD-77', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Alexander Burton" and "Alex Burton" one person and moved the candidate-committee link to the seated row; that committee is "Alex Burton for Indiana" (indiana 7925). Alex Burton holds Indiana House District 77.'),
  ('5479a358-9537-49f2-904d-8ac346d03976'::uuid, '4f57bead-e464-4a26-bc14-49f9599f2086'::uuid, 'Matthew Lehman', 'Matt Lehman', 'HD-79', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Matthew Lehman" and "Matt Lehman" one person and moved the candidate-committee link to the seated row; that committee is "Matt Lehman for State Representative" (indiana 5693). Matt Lehman holds Indiana House District 79.'),
  ('e4befb88-cfd5-4340-b0d8-a1444452b929'::uuid, '11a19d18-3b98-4b6a-b310-9ab4aba1f7c8'::uuid, 'Christopher Judy', 'Chris Judy', 'HD-83', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Christopher Judy" and "Chris Judy" one person and moved the candidate-committee link to the seated row; that committee is "Christopher Judy for State Representative" (indiana 6601). Chris Judy holds Indiana House District 83.'),
  ('68ad7f20-531b-4cff-af6b-53917a747d2b'::uuid, '890e2fa1-bd19-43ae-b445-c92b80496710'::uuid, 'Mitchell Gore', 'Mitch Gore', 'HD-89', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Mitchell Gore" and "Mitch Gore" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Mitch Gore" (indiana 7257). Mitch Gore holds Indiana House District 89.'),
  ('7b51204c-58b7-4009-b661-76528c83116e'::uuid, '4357b09a-6018-4e61-9147-23a0a184fa67'::uuid, 'Gregory Porter', 'Gregory W Porter', 'HD-96', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Gregory Porter" and "Gregory W Porter" one person and moved the candidate-committee link to the seated row; that committee is "Gregory W. Porter for State Representative District 96" (indiana 3546). Gregory W Porter holds Indiana House District 96.'),
  ('bd9318f2-97c1-4864-a2e2-5a67eb0e8b87'::uuid, '7427f323-978d-4f43-9c00-6cd976647f9b'::uuid, 'Vanessa Summers', 'Vanessa J Summers', 'HD-99', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Vanessa Summers" and "Vanessa J Summers" one person and moved the candidate-committee link to the seated row; that committee is "VANESSA J. SUMMERS FOR STATE REPRESENTATIVE" (indiana 3503). Vanessa J Summers holds Indiana House District 99.'),
  ('cad4ccac-0ca7-4eb4-935c-6ef2522c257f'::uuid, '8c12dbdc-8afa-409a-8681-928c2e23e93e'::uuid, 'Blake Johnson', 'Robert B Johnson', 'HD-100', 'COMMITTEE',
   'The duplicate''s only link is the Indiana candidate committee "Johnson for House" (indiana 7379), auto-discovered from 2025 contribution data; it names the member who holds Indiana House District 100, Robert B Johnson. The matcher behind CC_0102''s review never proposed this pair, so it was not reviewed then. The committee names only the surname; the identity rests on the duplicate''s own name: the General Assembly''s roster calls the District 100 member "Blake Johnson", and IN-2 (data/seed-in-legislature-2026/ROSTERS.md, R5) confirmed "Robert B Johnson" and "Blake Johnson" are one man, Robert Blake Johnson.'),
  ('cd1e3219-3ae8-415d-9050-73396fc14ebc'::uuid, 'cf6383ed-241b-4cbd-a51d-8bfe2eefdd3c'::uuid, 'Edward Charbonneau', 'Ed Charbonneau', 'SD-5', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Edward Charbonneau" and "Ed Charbonneau" one person and moved the candidate-committee link to the seated row; that committee is "Charbonneau for Senate" (indiana 5538). Ed Charbonneau holds Indiana Senate District 5.'),
  ('dc46bb80-ef45-404b-8dd9-726b9d81cdb3'::uuid, '5b09d9c2-ca04-4980-a6d6-6236ea0af802'::uuid, 'Michael Gaskill', 'Mike Gaskill', 'SD-25', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Michael Gaskill" and "Mike Gaskill" one person and moved the candidate-committee link to the seated row; that committee is "Mike Gaskill for Indiana" (indiana 7057). Mike Gaskill holds Indiana Senate District 25.'),
  ('37b2e296-0eae-40cc-aa17-e93b9d59a84b'::uuid, '5c6cb815-dfae-4883-91cf-c6428c7e2444'::uuid, 'Jeffrey Raatz', 'Jeff Raatz', 'SD-27', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Jeffrey Raatz" and "Jeff Raatz" one person and moved the candidate-committee link to the seated row; that committee is "Raatz for Indiana State Senate Committee" (indiana 6553). Jeff Raatz holds Indiana Senate District 27.'),
  ('89b7e353-c140-4526-9e0e-e580af29c2c0'::uuid, '868ca671-3b41-4a1e-96a0-a5e3ad1c945b'::uuid, 'Michael Crider`', 'Michael Crider', 'SD-28', 'COMMITTEE',
   'The duplicate''s only link is the Indiana candidate committee "Citizens for Crider" (indiana 6221), auto-discovered from 2025 contribution data; it names the member who holds Indiana Senate District 28, Michael Crider. The matcher behind CC_0102''s review never proposed this pair, so it was not reviewed then. The committee names only the surname; the duplicate''s name is "Michael Crider" with a stray backtick, the seated member''s exactly, and no other Crider sits in the General Assembly.'),
  ('bd42a261-b259-49bf-acc8-e396578335d3'::uuid, '6b6368a1-354d-4f28-9232-a6ec70198ab8'::uuid, 'Gregory Taylor', 'Greg Taylor', 'SD-33', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Gregory Taylor" and "Greg Taylor" one person and moved the candidate-committee link to the seated row; that committee is "Greg Taylor for State Senate Committee" (indiana 5688). Greg Taylor holds Indiana Senate District 33.'),
  ('261245b1-8434-488e-973f-60cc3a4ec979'::uuid, '3032d172-6b07-4c16-82d3-7e4f31f88375'::uuid, 'La Jackson', 'La Keisha Jackson', 'SD-34', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "La Jackson" and "La Keisha Jackson" one person and moved the candidate-committee link to the seated row; that committee is "Jackson for Senate" (indiana 7973). La Keisha Jackson holds Indiana Senate District 34.'),
  ('c9d271ff-fd2e-41ff-a482-05e8a5860a51'::uuid, '97c61094-b962-48b2-b6ef-de96b5f9bb7a'::uuid, 'Rodric Bray', 'Rodric D Bray', 'SD-37', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Rodric Bray" and "Rodric D Bray" one person and moved the candidate-committee link to the seated row; that committee is "Rodric D. Bray for State Senate" (indiana 6289). Rodric D Bray holds Indiana Senate District 37.'),
  ('d8460379-df08-4bae-bf27-c0965a9d57c6'::uuid, 'b27f2dd8-fb3c-4797-aed5-ea904768e915'::uuid, 'Gregory Goode', 'Greg Goode', 'SD-38', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Gregory Goode" and "Greg Goode" one person and moved the candidate-committee link to the seated row; that committee is "Committee to Elect Greg Goode" (indiana 7829). Greg Goode holds Indiana Senate District 38.'),
  ('69d76f0a-0139-46aa-908f-577d5b4e8870'::uuid, 'c473defa-6492-4cf7-a7c1-5f9a836ab6ac'::uuid, 'Randall Maxwell', 'Randy Maxwell', 'SD-43', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Randall Maxwell" and "Randy Maxwell" one person and moved the candidate-committee link to the seated row; that committee is "Maxwell For Indiana" (indiana 7817). Randy Maxwell holds Indiana Senate District 43.'),
  ('f214d00d-f073-4c9c-8047-b6507df82ea6'::uuid, '8f1088b4-48b5-40ed-95e6-16d8dabd2d33'::uuid, 'Eric Koch', 'Eric A Koch', 'SD-44', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Eric Koch" and "Eric A Koch" one person and moved the candidate-committee link to the seated row; that committee is "Eric Koch for State Senate" (indiana 4735). Eric A Koch holds Indiana Senate District 44.'),
  ('3fe5501c-d04e-4df9-aa5e-3ad1feb08b0b'::uuid, '8af9732c-8050-4732-acdf-6e2c8ed6e30b'::uuid, 'Christopher Garten', 'Chris Garten', 'SD-45', 'REVIEWED',
   'CC_0102''s hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "Christopher Garten" and "Chris Garten" one person and moved the candidate-committee link to the seated row; that committee is "Friends of Chris Garten" (indiana 6972). Chris Garten holds Indiana Senate District 45.');

CREATE TEMP TABLE cc_0554_src_before ON COMMIT DROP AS
SELECT count(*)::int AS on_retired,
       (SELECT count(*)::int FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.canonical_id = s.essentials_politician_id) AS on_canonical
  FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.retired_id = s.essentials_politician_id;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0554_plan;
  IF n <> 40 THEN RAISE EXCEPTION 'CC_0554 pre: plan holds % rows, expected 40', n; END IF;
  SELECT count(*) INTO n FROM (SELECT canonical_id FROM cc_0554_plan GROUP BY 1 HAVING count(*) > 1) x;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554 pre: % seated rows are the target of two merges', n; END IF;

  -- every retired row is still the inactive discovery row this file names (0 = already merged: stop)
  SELECT count(*) INTO n FROM cc_0554_plan p JOIN essentials.politicians r ON r.id = p.retired_id
   WHERE r.full_name = p.retired_name AND r.source = 'indiana_discovery' AND NOT r.is_active;
  IF n <> 40 THEN RAISE EXCEPTION 'CC_0554 pre: % of 40 retired rows are the inactive indiana_discovery rows named (already merged?)', n; END IF;

  -- every canonical row is the named, current holder of an Indiana legislative seat
  SELECT count(*) INTO n FROM cc_0554_plan p JOIN essentials.politicians c ON c.id = p.canonical_id
   WHERE c.full_name = p.canonical_name
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
                   JOIN essentials.districts d ON d.id = o.district_id
                  WHERE och.politician_id = c.id AND lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER'));
  IF n <> 40 THEN RAISE EXCEPTION 'CC_0554 pre: % of 40 canonical rows are the named sitting Indiana legislators', n; END IF;

  -- the retired rows hold nothing but the committee links of the COMMITTEE pairs
  SELECT (SELECT count(*) FROM essentials.office_terms t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM essentials.race_candidates t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM essentials.politician_images t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM essentials.politician_contacts t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM essentials.politician_name_aliases t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM inform.politician_answers t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM inform.evidence_items t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM inform.politician_context t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
    INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554 pre: the retired rows hold % rows in the checked tables, expected 0', n; END IF;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.retired_id = s.essentials_politician_id
   WHERE p.basis = 'COMMITTEE' AND s.source_system = 'indiana';
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0554 pre: % committee links on the COMMITTEE rows, expected 4', n; END IF;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.retired_id = s.essentials_politician_id
   WHERE NOT (p.basis = 'COMMITTEE' AND s.source_system = 'indiana');
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554 pre: % other source links on the retired rows, expected 0', n; END IF;
  -- UNIQUE (essentials_politician_id, source_system, external_id): a collision would abort the move
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.retired_id = s.essentials_politician_id
    JOIN transparent_motivations.politician_sources s2 ON s2.essentials_politician_id = p.canonical_id
     AND s2.source_system = s.source_system AND s2.external_id = s.external_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554 pre: % links would collide with one already on the seated row', n; END IF;
END $$;

UPDATE transparent_motivations.politician_sources s
   SET essentials_politician_id = p.canonical_id,
       notes = btrim(coalesce(s.notes, '')) || E'\n'
               || 'CC_0554 (2026-11-28): repointed from the duplicate indiana_discovery row "' || p.retired_name
               || '" to the sitting legislator "' || p.canonical_name || '" (' || p.seat || '), which the committee name identifies.',
       updated_at = now()
  FROM cc_0554_plan p
 WHERE s.essentials_politician_id = p.retired_id AND p.basis = 'COMMITTEE';

UPDATE essentials.politicians c
   SET alternate_names = array_append(coalesce(c.alternate_names, '{}'), p.retired_name)
  FROM cc_0554_plan p
 WHERE c.id = p.canonical_id
   AND NOT (p.retired_name = ANY (coalesce(c.alternate_names, '{}')));

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, evidence, moved)
SELECT p.retired_id, p.canonical_id, p.retired_name, 'CC_0554', p.evidence,
       jsonb_build_object('transparent_motivations.politician_sources', CASE WHEN p.basis = 'COMMITTEE' THEN 1 ELSE 0 END,
                          'essentials.office_terms', 0, 'essentials.politician_images_deleted', 0)
  FROM cc_0554_plan p
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_merges m WHERE m.retired_id = p.retired_id);

DELETE FROM essentials.politicians r USING cc_0554_plan p WHERE r.id = p.retired_id;

DO $$
DECLARE n int; b_ret int; b_can int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians r JOIN cc_0554_plan p ON p.retired_id = r.id;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554: % retired rows still exist', n; END IF;

  SELECT count(*) INTO n FROM essentials.politician_merges m JOIN cc_0554_plan p
      ON p.retired_id = m.retired_id AND p.canonical_id = m.canonical_id AND m.migration = 'CC_0554' AND m.evidence = p.evidence;
  IF n <> 40 THEN RAISE EXCEPTION 'CC_0554: % of 40 merges recorded with their evidence', n; END IF;

  -- each seated row carries its retired name exactly once, and is still seated
  SELECT count(*) INTO n FROM cc_0554_plan p JOIN essentials.politicians c ON c.id = p.canonical_id
   WHERE array_position(c.alternate_names, p.retired_name) IS NOT NULL
     AND array_length(array_positions(c.alternate_names, p.retired_name), 1) = 1;
  IF n <> 40 THEN RAISE EXCEPTION 'CC_0554: % of 40 seated rows carry the retired name once in alternate_names', n; END IF;

  -- the links moved, none created or lost: before (retired + canonical) = after (canonical)
  SELECT on_retired, on_canonical INTO b_ret, b_can FROM cc_0554_src_before;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.canonical_id = s.essentials_politician_id;
  IF b_ret <> 4 OR n <> b_ret + b_can THEN
    RAISE EXCEPTION 'CC_0554: source links before % on retired + % on seated, after % on seated (expected 4 to move)', b_ret, b_can, n;
  END IF;

  -- the four moved links sit on the right people
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.canonical_id = s.essentials_politician_id
   WHERE p.basis = 'COMMITTEE' AND s.source_system = 'indiana' AND s.notes LIKE '%CC_0554 (2026-11-28): repointed from the duplicate indiana_discovery row "' || p.retired_name || '"%';
  IF n <> 4 THEN RAISE EXCEPTION 'CC_0554: % of 4 moved committee links sit on their seated member', n; END IF;

  RAISE NOTICE 'CC_0554 ok: % duplicate rows merged into sitting Indiana legislators, % committee links moved, alternate names recorded', 40, b_ret;
END
$$;

COMMIT;
