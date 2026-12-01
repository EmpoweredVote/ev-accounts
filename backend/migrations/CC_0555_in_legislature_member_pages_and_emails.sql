-- CC_0555 — the legislature's own member page for all 150 Indiana legislators, and 54 verified official emails.
-- Indiana legislature deep seed.
--
-- WHY. 135 of the 150 sitting Indiana legislators carried no web page and 136 no email. Operator request
-- 2026-11-28: "Add the email and web page for all 150."
--
-- 🔴 ANTIPARTISAN (operator, 2026-11-28: "Our platform is antipartisan, we don't celebrate any political
-- parties"). So the WEB PAGE written is the General Assembly's own member page — iga.in.gov, the state's
-- site, no party branding — never a caucus site. No contact-form URL is written: every member's form is
-- hosted on a party caucus site. Party itself is not written anywhere (it lives on races.primary_party).
--
-- WEB PAGE (150 of 150). https://iga.in.gov/legislative/2027/legislators/<lpid>, from the General Assembly's
-- 2027 roster (iga.in.gov/api/getLegislators?session_lpid=session_2027, read 2026-11-28, 150 rows), joined
-- to our seat holders on (chamber, district) with a surname check: 150 of 150 (House 62 "Amy Oliver" is the
-- roster's "Amy Huffman Oliver"). Prepended to politicians.urls, so it is the first link shown.
--
-- EMAIL (54). Official state addresses, h<district>@iga.in.gov, for the 54 House members whose caucus
-- member page prints one. A page was accepted only when it named the member, named the same House district
-- as the roster, and printed h<that district>@iga.in.gov (the pages also quote other members' addresses
-- in news posts; only the member's own district address is taken). 54 of 54 accepted. The page each was
-- read from is in data/seed-in-legislature-2026/contacts-2027/plan.json; it is NOT written to the profile.
--   ⚠ COVERAGE IS UNEVEN, AND THE OPERATOR CHOSE IT KNOWINGLY (2026-11-28). Only that one caucus prints
--   member emails; the other House caucus and both Senate caucuses publish contact forms only, and the
--   General Assembly's API carries a busemail for 26 members, mostly personal or campaign addresses
--   (Gmail, AOL, campaign domains), which were NOT used. No address was composed from the h##/s##
--   pattern: the operator ruled "store only what an official page shows" over "fill by pattern".
--   3 of the 54 already held the same address (HD-46, HD-60, HD-65): no change for them.
--
-- 🔴 PRIOR VALUES (an UPDATE is final). Measured on production 2026-11-28. urls: 134 NULL, 1 '{}',
-- the rest as listed. email_addresses: 135 NULL, 1 '{}', the rest as listed. Every prior value is
-- also in this file's VALUES list (prior_urls, prior_emails) and the post-verify asserts each survives
-- unchanged after the new value: this file only PREPENDS, it removes and reorders nothing.
--   HD-46  Bob Heaton           email_addresses ["h46@iga.in.gov"]
--          urls ["https://www.indianahouserepublicans.com/members/leadership/bob-heaton/","https://www.linkedin.com/in/bob-heaton-a4460110/","https://www.indianahouserepublicans.com/members/leadership/bob-heaton/","https://en.wikipedia.org/wiki/Bob_Heaton"]
--   HD-60  Peggy Mayfield       email_addresses ["h60@iga.in.gov"]
--          urls ["https://www.indianahouserepublicans.com/members/general/peggy-mayfield/","https://www.linkedin.com/in/peggy-mayfield-37313549/","https://www.indianahouserepublicans.com/members/general/peggy-mayfield/","https://www.facebook.com/p/Peggy-Mayfield-State-Representative-District-60-100057860719512/","https://en.wikipedia.org/wiki/Peggy_Mayfield"]
--   HD-61  Matt Pierce          email_addresses ["h61@iga.in.gov"]
--          urls ["https://www.indianahousedemocrats.org/members/matt-pierce","https://en.wikipedia.org/wiki/Matt_Pierce","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-pierce"]
--   HD-62  Amy Oliver           email_addresses null
--          urls ["https://www.voteamyoliver.com/"]
--   HD-65  Chris D May          email_addresses ["h65@iga.in.gov"]
--          urls ["https://www.indianahouserepublicans.com/members/general/chris-may/","https://www.indianahouserepublicans.com/members/general/chris-may/","https://www.facebook.com/RepChrisMay/","https://en.wikipedia.org/wiki/Christopher_May","https://www.linkedin.com/in/chris-may-a587b4274/"]
--   HD-96  Gregory W Porter     email_addresses ["h96@iga.in.gov"]
--          urls ["https://www.indianahousedemocrats.org/members/greg-porter","https://www.linkedin.com/in/greg-porter-336b942a/","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-porter","https://en.wikipedia.org/wiki/Greg_Porter"]
--   HD-97  Justin Moed          email_addresses ["h97@iga.in.gov"]
--          urls ["https://www.indianahousedemocrats.org/members/justin-moed","https://www.linkedin.com/in/justin-moed-4365b53/","https://en.wikipedia.org/wiki/Justin_Moed","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-moed"]
--   HD-98  Robin Shackleford    email_addresses ["h98@iga.in.gov"]
--          urls ["https://www.indianahousedemocrats.org/members/robin-shackleford","https://www.linkedin.com/in/robinshackleford/","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-shackleford","https://en.wikipedia.org/wiki/Robin_Shackleford"]
--   HD-99  Vanessa J Summers    email_addresses ["h99@iga.in.gov"]
--          urls ["https://www.indianahousedemocrats.org/members/vanessa-summers","https://en.wikipedia.org/wiki/Vanessa_Summers","https://www.linkedin.com/in/vanessa-summers-95902b14b/","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-summers"]
--   HD-100 Robert B Johnson     email_addresses ["h100@iga.in.gov"]
--          urls ["https://www.indianahousedemocrats.org/members/blake-johnson","https://www.indianahousedemocrats.org/blake-johnson-need-help","https://www.linkedin.com/in/blake-johnson-31aa1510","https://www.facebook.com/RBlakeJohnson/","https://www.instagram.com/indyblakej/","https://en.wikipedia.org/wiki/Blake_Johnson"]
--   SD-31  Kerry J Forestal     email_addresses ["ContactMCSO@indy.gov"]
--          urls ["https://www.indy.gov/agency/marion-county-sheriffs-office","https://www.facebook.com/MarionCountySheriff/","https://twitter.com/MCSO_IN"]
--   SD-33  Greg Taylor          email_addresses ["s33@iga.in.gov"]
--          urls ["https://indianasenatedemocrats.org/senator/s33/","https://www.linkedin.com/in/gregory-g-taylor-07570714/","https://indianasenatedemocrats.org/member/contact-taylor/","https://www.facebook.com/GregTylrz","https://x.com/sen_gregtaylor","https://en.wikipedia.org/wiki/Greg_Taylor_(politician)"]
--   SD-37  Rodric D Bray        email_addresses ["Senator.Bray@iga.in.gov"]
--          urls ["https://www.indianasenaterepublicans.com/bray","https://www.linkedin.com/in/rod-bray-63338316/","https://www.indianasenaterepublicans.com/contact-me-s37","https://en.wikipedia.org/wiki/Rodric_Bray","https://x.com/bray_rodric"]
--   SD-40  Shelli Yoder         email_addresses ["s40@iga.in.gov"]
--          urls ["https://indianasenatedemocrats.org/senator/s40/","https://www.linkedin.com/in/shelliyoder/","https://indianasenatedemocrats.org/member/contact-yoder/","https://www.facebook.com/Shellitg","https://x.com/SenatorYoder","https://www.instagram.com/senatoryoder/","https://en.wikipedia.org/wiki/Shelli_Yoder"]
--   SD-44  Eric A Koch          email_addresses ["Senator.Koch@iga.in.gov"]
--          urls ["https://www.indianasenaterepublicans.com/koch","https://en.wikipedia.org/wiki/Eric_Koch_(politician)","https://www.indianasenaterepublicans.com/contact-me-s44","https://www.facebook.com/EricKochforIndiana/"]
--
-- ⚠ NOT TOUCHED, worth a separate look: Senate 31 Kerry Forestal still carries the Marion County Sheriff's
-- office email and links (above) from when he held that office.
--
-- STATUS: APPLIED to prod 2026-11-28. Dry run OK; tamper controls: appending instead of prepending the page fired gate 1,
--   writing an unverified email fired gate 4. 🔴 APPLIED: do not regenerate this file.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0555_in_legislature_member_pages_and_emails.sql

BEGIN;

CREATE TEMP TABLE cc_0555_plan (politician_id uuid PRIMARY KEY, name text, seat text, iga_page text NOT NULL, email text,
  prior_urls text[], prior_emails text[]) ON COMMIT DROP;
INSERT INTO cc_0555_plan VALUES
  ('9ec5d907-b5d8-4f16-8379-703f748b58e0'::uuid, 'Carolyn Jackson', 'HD-1', 'https://iga.in.gov/legislative/2027/legislators/legislator_carolyn_jackson_1', NULL, NULL, NULL),
  ('7c19c055-65b3-4ab0-b93e-f10e06036974'::uuid, 'Earl Harris', 'HD-2', 'https://iga.in.gov/legislative/2027/legislators/legislator_earl_harris_1', NULL, NULL, NULL),
  ('cf1be32b-b0f4-47b7-9a46-1394f65987e6'::uuid, 'Ragen Hatcher', 'HD-3', 'https://iga.in.gov/legislative/2027/legislators/legislator_ragen_hatcher_1', NULL, NULL, NULL),
  ('c4e35129-c551-40d6-909c-5d548b8d1f4a'::uuid, 'Ryan Kominakis', 'HD-4', 'https://iga.in.gov/legislative/2027/legislators/legislator_ryan_kominakis_1', NULL, NULL, NULL),
  ('3a09b188-5e74-4661-9be1-f58865808bd0'::uuid, 'Alex Wait', 'HD-5', 'https://iga.in.gov/legislative/2027/legislators/legislator_alex_wait_1', NULL, NULL, NULL),
  ('fd414331-30b2-4be3-93f1-54b51af4ac49'::uuid, 'Maureen Bauer', 'HD-6', 'https://iga.in.gov/legislative/2027/legislators/legislator_maureen_bauer_1', NULL, NULL, NULL),
  ('6ab10a36-52d6-4d7a-b039-60416eb5fd3f'::uuid, 'Jake Teshka', 'HD-7', 'https://iga.in.gov/legislative/2027/legislators/legislator_jake_teshka_1', 'h7@iga.in.gov', NULL, NULL),
  ('25b4eea9-089e-4a33-b39b-a6a7af676ac8'::uuid, 'Ryan Dvorak', 'HD-8', 'https://iga.in.gov/legislative/2027/legislators/legislator_ryan_dvorak_697', NULL, NULL, NULL),
  ('7d57b1de-6690-44fe-a995-e430a3f7748e'::uuid, 'Randy Novak', 'HD-9', 'https://iga.in.gov/legislative/2027/legislators/legislator_randy_novak_1', NULL, NULL, NULL),
  ('bda78cce-1711-433e-bdc3-83aa364c1fd2'::uuid, 'Chuck Moseley', 'HD-10', 'https://iga.in.gov/legislative/2027/legislators/legislator_charles_moseley_973', NULL, NULL, NULL),
  ('36b039a6-2224-4b73-90b4-2de142d16183'::uuid, 'Mike Aylesworth', 'HD-11', 'https://iga.in.gov/legislative/2027/legislators/legislator_mike_aylesworth_1', 'h11@iga.in.gov', NULL, NULL),
  ('4a12bdcb-e722-426e-b2e7-338acac23f40'::uuid, 'Mike Andrade', 'HD-12', 'https://iga.in.gov/legislative/2027/legislators/legislator_mike_andrade_1', NULL, NULL, NULL),
  ('e469d4ca-dcc0-4e2a-8cd2-d8e7bed54a3b'::uuid, 'Matt Commons', 'HD-13', 'https://iga.in.gov/legislative/2027/legislators/legislator_matt_commons_1', 'h13@iga.in.gov', NULL, NULL),
  ('6c52f78a-51c2-4b1f-b91d-a0c9451f5cc2'::uuid, 'Vernon Smith', 'HD-14', 'https://iga.in.gov/legislative/2027/legislators/legislator_vernon_smith_230', NULL, NULL, NULL),
  ('98255886-e292-47e7-bfd1-8bfe760bb460'::uuid, 'Harold Slager', 'HD-15', 'https://iga.in.gov/legislative/2027/legislators/legislator_harold_slager_1111', 'h15@iga.in.gov', NULL, NULL),
  ('634d4e4c-57e4-454d-9e40-94e6a0e46f04'::uuid, 'Kendell Culp', 'HD-16', 'https://iga.in.gov/legislative/2027/legislators/legislator_kendell_culp_1', 'h16@iga.in.gov', NULL, NULL),
  ('45e48053-6db5-4e63-a5d7-2ad613340bd9'::uuid, 'Jack Jordan', 'HD-17', 'https://iga.in.gov/legislative/2027/legislators/legislator_jack_jordan_1', 'h17@iga.in.gov', NULL, NULL),
  ('1e239b16-89e0-4a93-9724-0df547e079f3'::uuid, 'David Abbott', 'HD-18', 'https://iga.in.gov/legislative/2027/legislators/legislator_david_abbott_1', 'h18@iga.in.gov', NULL, NULL),
  ('347c367c-ec8c-44c5-8b92-85ac13c8986a'::uuid, 'Nicholas Neal', 'HD-19', 'https://iga.in.gov/legislative/2027/legislators/legislator_nick_neal_1', NULL, NULL, NULL),
  ('9e2a7aa6-bc33-4c2d-91bb-71f766d49a2e'::uuid, 'Jim Pressel', 'HD-20', 'https://iga.in.gov/legislative/2027/legislators/legislator_jim_pressel_1', 'h20@iga.in.gov', NULL, NULL),
  ('48f99b45-486d-4d6d-8f48-ed21a793778f'::uuid, 'Timothy Wesco', 'HD-21', 'https://iga.in.gov/legislative/2027/legislators/legislator_timothy_wesco_1025', 'h21@iga.in.gov', NULL, NULL),
  ('4c3f4c61-882e-487b-a1dc-2fafce2539de'::uuid, 'Craig Snow', 'HD-22', 'https://iga.in.gov/legislative/2027/legislators/legislator_craig_snow_1', 'h22@iga.in.gov', NULL, NULL),
  ('65534e3a-7ea3-4e85-98f8-57c6c3082ad2'::uuid, 'Ethan Manning', 'HD-23', 'https://iga.in.gov/legislative/2027/legislators/legislator_ethan_manning_1', 'h23@iga.in.gov', NULL, NULL),
  ('228786e5-8dd0-4be4-ae94-5ebdf286e198'::uuid, 'Racheal Bleicher', 'HD-24', 'https://iga.in.gov/legislative/2027/legislators/legislator_racheal_bleicher_1', NULL, NULL, NULL),
  ('ebd339e5-0b0a-4b54-9f32-fd2954098566'::uuid, 'Tiffany Stoner', 'HD-25', 'https://iga.in.gov/legislative/2027/legislators/legislator_tiffany_stoner_1', NULL, NULL, NULL),
  ('1c1d4016-93b8-4a97-9166-077921868027'::uuid, 'Chris Campbell', 'HD-26', 'https://iga.in.gov/legislative/2027/legislators/legislator_christine_campbell_1', NULL, NULL, NULL),
  ('4b0d1306-5004-482c-b5e4-44a6c1d542eb'::uuid, 'Sheila Klinker', 'HD-27', 'https://iga.in.gov/legislative/2027/legislators/legislator_sheila_klinker_212', NULL, NULL, NULL),
  ('3688a87d-4b4c-400c-ab5a-52c90896ef2f'::uuid, 'Jeffrey Thompson', 'HD-28', 'https://iga.in.gov/legislative/2027/legislators/legislator_jeffrey_thompson_529', 'h28@iga.in.gov', NULL, NULL),
  ('e0244003-7c41-48ba-863c-12cff608642b'::uuid, 'Alaina Shonkwiler', 'HD-29', 'https://iga.in.gov/legislative/2027/legislators/legislator_alaina_shonkwiler_1', 'h29@iga.in.gov', NULL, NULL),
  ('c2ea11d6-b6a8-45b4-8dcb-b9d80e955123'::uuid, 'Paula Davis', 'HD-30', 'https://iga.in.gov/legislative/2027/legislators/legislator_paula_davis_1', 'h30@iga.in.gov', NULL, NULL),
  ('1e3c9273-2989-4511-9763-a431394792de'::uuid, 'Lori Goss-reaves', 'HD-31', 'https://iga.in.gov/legislative/2027/legislators/legislator_lori_goss_reaves_1', 'h31@iga.in.gov', NULL, NULL),
  ('7c2a4bfe-f6e1-406f-ac8c-dfc849036a83'::uuid, 'Victoria Garcia Wilburn', 'HD-32', 'https://iga.in.gov/legislative/2027/legislators/legislator_victoria_garcia_wilburn_1', NULL, NULL, NULL),
  ('a2bb7489-51a4-4498-be87-ef040eae4ccf'::uuid, 'J.D. Prescott', 'HD-33', 'https://iga.in.gov/legislative/2027/legislators/legislator_john_prescott_1', 'h33@iga.in.gov', NULL, NULL),
  ('b94e17e0-a60f-4b1b-b17b-c154bd464433'::uuid, 'Sara Gullion', 'HD-34', 'https://iga.in.gov/legislative/2027/legislators/legislator_sara_gullion_1', NULL, NULL, NULL),
  ('d9ca3eac-f51d-4d1a-b7ae-df5249459d24'::uuid, 'Elizabeth Rowray', 'HD-35', 'https://iga.in.gov/legislative/2027/legislators/legislator_elizabeth_rowray_1', 'h35@iga.in.gov', NULL, NULL),
  ('7de22de9-fedc-46c9-9072-676f5cad4e3b'::uuid, 'Kim Townsend', 'HD-36', 'https://iga.in.gov/legislative/2027/legislators/legislator_kim_townsend_1', NULL, NULL, NULL),
  ('5335b14a-2eaf-4878-b41b-bc0a009df104'::uuid, 'Lauren Cole', 'HD-37', 'https://iga.in.gov/legislative/2027/legislators/legislator_lauren_cole_1', NULL, NULL, NULL),
  ('89648ec2-7768-41b2-8dfd-4e8297f3d3b2'::uuid, 'Heath VanNatter', 'HD-38', 'https://iga.in.gov/legislative/2027/legislators/legislator_heath_vannatter_956', 'h38@iga.in.gov', NULL, NULL),
  ('9ad1db62-bd80-4aa1-a59c-63be14917321'::uuid, 'Lindsay Gramlich', 'HD-39', 'https://iga.in.gov/legislative/2027/legislators/legislator_lindsay_gramlich_1', NULL, NULL, NULL),
  ('15a1a3f8-10e5-4c08-93be-af38f7a71e00'::uuid, 'William Colteryahn', 'HD-40', 'https://iga.in.gov/legislative/2027/legislators/legislator_william_colteryahn_1', NULL, NULL, NULL),
  ('6a200c04-7360-455e-b43d-f0ab2591a3cc'::uuid, 'Mark Genda', 'HD-41', 'https://iga.in.gov/legislative/2027/legislators/legislator_mark_genda_1', 'h41@iga.in.gov', NULL, NULL),
  ('d64c6b22-8a5a-41d2-b53b-c75fb57d1425'::uuid, 'Tim Yocum', 'HD-42', 'https://iga.in.gov/legislative/2027/legislators/legislator_tim_yocum_1', 'h42@iga.in.gov', NULL, NULL),
  ('40200c4e-48b7-41b2-9c58-c8f2ab890ca4'::uuid, 'Tonya Pfaff', 'HD-43', 'https://iga.in.gov/legislative/2027/legislators/legislator_tonya_pfaff_1', NULL, NULL, NULL),
  ('60dec8ad-4ae4-4ff8-bf99-a4d5df5aeb7b'::uuid, 'Beau Baird', 'HD-44', 'https://iga.in.gov/legislative/2027/legislators/legislator_beau_baird_1', 'h44@iga.in.gov', NULL, NULL),
  ('65aadaef-c855-4fb7-907a-b7adae5d9559'::uuid, 'Kellie Streeter', 'HD-45', 'https://iga.in.gov/legislative/2027/legislators/legislator_kellie_streeter_1', 'h45@iga.in.gov', NULL, NULL),
  ('77261f08-6172-4a58-a5d6-446c2b84a50e'::uuid, 'Bob Heaton', 'HD-46', 'https://iga.in.gov/legislative/2027/legislators/legislator_robert_heaton_1030', 'h46@iga.in.gov', ARRAY['https://www.indianahouserepublicans.com/members/leadership/bob-heaton/', 'https://www.linkedin.com/in/bob-heaton-a4460110/', 'https://www.indianahouserepublicans.com/members/leadership/bob-heaton/', 'https://en.wikipedia.org/wiki/Bob_Heaton']::text[], ARRAY['h46@iga.in.gov']::text[]),
  ('ca38dc89-dd3d-4a95-9f0f-9b5292a323e6'::uuid, 'Robb Greene', 'HD-47', 'https://iga.in.gov/legislative/2027/legislators/legislator_robb_greene_1', 'h47@iga.in.gov', NULL, NULL),
  ('fcad2ac3-c7e5-49a7-8452-e7c951d3be87'::uuid, 'Doug Miller', 'HD-48', 'https://iga.in.gov/legislative/2027/legislators/legislator_doug_miller_1', 'h48@iga.in.gov', NULL, NULL),
  ('b5a9a489-0784-428a-b1ed-81fd40e07ff5'::uuid, 'Joanna King', 'HD-49', 'https://iga.in.gov/legislative/2027/legislators/legislator_joanna_king_1', 'h49@iga.in.gov', NULL, NULL),
  ('7683de6a-e18c-42d2-9c90-6f5fe38f6932'::uuid, 'Lorissa Sweet', 'HD-50', 'https://iga.in.gov/legislative/2027/legislators/legislator_lorissa_sweet_1', 'h50@iga.in.gov', NULL, NULL),
  ('c777bab7-48a7-4960-8a2e-bd840e62acc7'::uuid, 'Tony Isa', 'HD-51', 'https://iga.in.gov/legislative/2027/legislators/legislator_tony_isa_1', 'h51@iga.in.gov', NULL, NULL),
  ('7dad2d17-6a9d-49ec-9b5b-621b60f929d0'::uuid, 'Ben Smaltz', 'HD-52', 'https://iga.in.gov/legislative/2027/legislators/legislator_ben_smaltz_1118', 'h52@iga.in.gov', NULL, NULL),
  ('e869ec2a-2b8e-4b1f-a725-3f8cd4a2c48a'::uuid, 'Ethan Lawson', 'HD-53', 'https://iga.in.gov/legislative/2027/legislators/legislator_ethan_lawson_1', 'h53@iga.in.gov', NULL, NULL),
  ('95e4f47c-a7e4-48c4-8b89-016c4cf3a44a'::uuid, 'Cory Criswell', 'HD-54', 'https://iga.in.gov/legislative/2027/legislators/legislator_cory_criswell_1', 'h54@iga.in.gov', NULL, NULL),
  ('0408c7bf-e5f9-4754-b978-ad45e317afca'::uuid, 'Lindsay Patterson', 'HD-55', 'https://iga.in.gov/legislative/2027/legislators/legislator_lindsay_patterson_1', 'h55@iga.in.gov', NULL, NULL),
  ('a4fe4191-b012-433e-87f0-f910142e93be'::uuid, 'Randy Retter', 'HD-56', 'https://iga.in.gov/legislative/2027/legislators/legislator_randy_retter_1', 'h56@iga.in.gov', NULL, NULL),
  ('f3c7b671-a50a-4d3a-9e60-7a169a2aeb21'::uuid, 'Wesley Bennett', 'HD-57', 'https://iga.in.gov/legislative/2027/legislators/legislator_wes_bennett_1', 'h57@iga.in.gov', NULL, NULL),
  ('3fcf8719-14ca-4160-9fb7-059f31d3b2bd'::uuid, 'John Reed', 'HD-58', 'https://iga.in.gov/legislative/2027/legislators/legislator_john_reed_1', 'h58@iga.in.gov', NULL, NULL),
  ('217b8c85-424b-41df-aa1b-7818425623d7'::uuid, 'Ryan Lauer', 'HD-59', 'https://iga.in.gov/legislative/2027/legislators/legislator_ryan_lauer_1', 'h59@iga.in.gov', NULL, NULL),
  ('f84421ea-eb49-44c3-a6a7-a3cfaf5dc745'::uuid, 'Peggy Mayfield', 'HD-60', 'https://iga.in.gov/legislative/2027/legislators/legislator_peggy_mayfield_1121', 'h60@iga.in.gov', ARRAY['https://www.indianahouserepublicans.com/members/general/peggy-mayfield/', 'https://www.linkedin.com/in/peggy-mayfield-37313549/', 'https://www.indianahouserepublicans.com/members/general/peggy-mayfield/', 'https://www.facebook.com/p/Peggy-Mayfield-State-Representative-District-60-100057860719512/', 'https://en.wikipedia.org/wiki/Peggy_Mayfield']::text[], ARRAY['h60@iga.in.gov']::text[]),
  ('72dd5219-490f-48bb-986e-183a6098d602'::uuid, 'Matt Pierce', 'HD-61', 'https://iga.in.gov/legislative/2027/legislators/legislator_matthew_pierce_708', NULL, ARRAY['https://www.indianahousedemocrats.org/members/matt-pierce', 'https://en.wikipedia.org/wiki/Matt_Pierce', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-pierce']::text[], ARRAY['h61@iga.in.gov']::text[]),
  ('a6926086-aa11-4f42-bcd7-bf74c1e1a540'::uuid, 'Amy Oliver', 'HD-62', 'https://iga.in.gov/legislative/2027/legislators/legislator_amy_huffmanoliver_1', NULL, ARRAY['https://www.voteamyoliver.com/']::text[], NULL),
  ('d098cb69-71ae-4710-872d-8d43e3f55158'::uuid, 'Amy Kippenbrock', 'HD-63', 'https://iga.in.gov/legislative/2027/legislators/legislator_amy_kippenbrock_1', 'h63@iga.in.gov', NULL, NULL),
  ('b0862650-00c3-480e-9d92-745fdae38121'::uuid, 'Matt Hostettler', 'HD-64', 'https://iga.in.gov/legislative/2027/legislators/legislator_matthew_hostettler_1', 'h64@iga.in.gov', NULL, NULL),
  ('8e050c00-d5d8-447a-8a50-3af1688c7aea'::uuid, 'Chris D May', 'HD-65', 'https://iga.in.gov/legislative/2027/legislators/legislator_chris_may_1', 'h65@iga.in.gov', ARRAY['https://www.indianahouserepublicans.com/members/general/chris-may/', 'https://www.indianahouserepublicans.com/members/general/chris-may/', 'https://www.facebook.com/RepChrisMay/', 'https://en.wikipedia.org/wiki/Christopher_May', 'https://www.linkedin.com/in/chris-may-a587b4274/']::text[], ARRAY['h65@iga.in.gov']::text[]),
  ('2a4695f6-047a-46bb-82f4-c7360b97f203'::uuid, 'Zach Payne', 'HD-66', 'https://iga.in.gov/legislative/2027/legislators/legislator_zach_payne_1', 'h66@iga.in.gov', NULL, NULL),
  ('cc05de9f-a03a-4049-8d7f-5e4c5b0677e2'::uuid, 'Alex Zimmerman', 'HD-67', 'https://iga.in.gov/legislative/2027/legislators/legislator_alex_zimmerman_1', 'h67@iga.in.gov', NULL, NULL),
  ('ea05323c-8b6d-4b16-873c-083d9873889d'::uuid, 'Garrett Bascom', 'HD-68', 'https://iga.in.gov/legislative/2027/legislators/legislator_garrett_bascom_1', 'h68@iga.in.gov', NULL, NULL),
  ('d758604c-9dd9-4a00-ac09-90713a7bc4be'::uuid, 'Jim Lucas', 'HD-69', 'https://iga.in.gov/legislative/2027/legislators/legislator_jim_lucas_1123', 'h69@iga.in.gov', NULL, NULL),
  ('bb0378b2-71eb-4c6a-ae19-d58164dd29ec'::uuid, 'Scott Fluhr', 'HD-70', 'https://iga.in.gov/legislative/2027/legislators/legislator_scott_fluhr_1', 'h70@iga.in.gov', NULL, NULL),
  ('96c44dcf-92c5-432f-bd5a-f8cf641ed432'::uuid, 'Wendy Dant Chesser', 'HD-71', 'https://iga.in.gov/legislative/2027/legislators/legislator_wendy_dant_chesser_1', NULL, NULL, NULL),
  ('05c0fc4a-bbfd-4a9f-a8ae-94032596908f'::uuid, 'Michele Henry', 'HD-72', 'https://iga.in.gov/legislative/2027/legislators/legislator_michele_henry_1', NULL, NULL, NULL),
  ('c93d27ca-26e9-46a1-a261-ed127313d43b'::uuid, 'Jennifer Meltzer', 'HD-73', 'https://iga.in.gov/legislative/2027/legislators/legislator_jennifer_meltzer_1', 'h73@iga.in.gov', NULL, NULL),
  ('c94874d1-e92b-4b64-8c11-d0108d935583'::uuid, 'Steve Bartels', 'HD-74', 'https://iga.in.gov/legislative/2027/legislators/legislator_stephen_bartels_1', 'h74@iga.in.gov', NULL, NULL),
  ('cd5fc12d-8d96-41e2-97ca-e00d28b1069a'::uuid, 'Cindy Ledbetter', 'HD-75', 'https://iga.in.gov/legislative/2027/legislators/legislator_cindy_ledbetter_1', 'h75@iga.in.gov', NULL, NULL),
  ('b79f38f2-02a9-4659-b4df-9e12535a2255'::uuid, 'Wendy Mcnamara', 'HD-76', 'https://iga.in.gov/legislative/2027/legislators/legislator_wendy_mcnamara_1046', 'h76@iga.in.gov', NULL, NULL),
  ('3e91e841-173c-4b60-bff2-a53774334d6a'::uuid, 'Alex Burton', 'HD-77', 'https://iga.in.gov/legislative/2027/legislators/legislator_alex_burton_1', NULL, NULL, NULL),
  ('bba53cbb-15de-432f-9d6e-d0ab431eac15'::uuid, 'Timothy O''brien', 'HD-78', 'https://iga.in.gov/legislative/2027/legislators/legislator_timothy_obrien_1', 'h78@iga.in.gov', NULL, NULL),
  ('4f57bead-e464-4a26-bc14-49f9599f2086'::uuid, 'Matt Lehman', 'HD-79', 'https://iga.in.gov/legislative/2027/legislators/legislator_matthew_lehman_987', 'h79@iga.in.gov', NULL, NULL),
  ('3dc58f52-11b7-43f3-80ce-64e4f82a0e7a'::uuid, 'Philip Giaquinta', 'HD-80', 'https://iga.in.gov/legislative/2027/legislators/legislator_philip_giaquinta_879', NULL, NULL, NULL),
  ('a9bf758c-e902-40cc-ace0-b306c63eb936'::uuid, 'Martin Carbaugh', 'HD-81', 'https://iga.in.gov/legislative/2027/legislators/legislator_martin_carbaugh_1125', 'h81@iga.in.gov', NULL, NULL),
  ('32fbb733-d65c-457b-8ef0-f52e1701d284'::uuid, 'Kyle Miller', 'HD-82', 'https://iga.in.gov/legislative/2027/legislators/legislator_kyle_miller_1', NULL, NULL, NULL),
  ('11a19d18-3b98-4b6a-b310-9ab4aba1f7c8'::uuid, 'Chris Judy', 'HD-83', 'https://iga.in.gov/legislative/2027/legislators/legislator_christopher_judy_1', 'h83@iga.in.gov', NULL, NULL),
  ('93d73d6a-d22b-4fa2-9dd5-a39f023bfd17'::uuid, 'Misti Meehan', 'HD-84', 'https://iga.in.gov/legislative/2027/legislators/legislator_misti_meehan_1', NULL, NULL, NULL),
  ('25b37d28-3c79-44bc-b5ee-6ff777d43c5e'::uuid, 'Dave Heine', 'HD-85', 'https://iga.in.gov/legislative/2027/legislators/legislator_dave_heine_1', 'h85@iga.in.gov', NULL, NULL),
  ('3de8d183-2323-45d5-a178-4d24b8f56702'::uuid, 'Edward Delaney', 'HD-86', 'https://iga.in.gov/legislative/2027/legislators/legislator_edward_delaney_988', NULL, NULL, NULL),
  ('4810c896-5f26-41c4-837d-f1e8f5f6dc53'::uuid, 'Carey Hamilton', 'HD-87', 'https://iga.in.gov/legislative/2027/legislators/legislator_carey_hamilton_1', NULL, NULL, NULL),
  ('2938f29e-8356-4280-baf6-e2b5e4f2540f'::uuid, 'Stephanie Yocum', 'HD-88', 'https://iga.in.gov/legislative/2027/legislators/legislator_stephanie_yocum_1', NULL, NULL, NULL),
  ('890e2fa1-bd19-43ae-b445-c92b80496710'::uuid, 'Mitch Gore', 'HD-89', 'https://iga.in.gov/legislative/2027/legislators/legislator_mitch_gore_1', NULL, NULL, NULL),
  ('c430ec9f-d354-4807-9d5d-459a7b8a3134'::uuid, 'David Boyd', 'HD-90', 'https://iga.in.gov/legislative/2027/legislators/legislator_david_boyd_1', NULL, NULL, NULL),
  ('aacec14d-d38e-4a4e-9da9-0597e4771d0b'::uuid, 'Jarren Hurt', 'HD-91', 'https://iga.in.gov/legislative/2027/legislators/legislator_jarren_hurt_1', NULL, NULL, NULL),
  ('6a849ebb-4642-409f-98fc-4a85598fdd8c'::uuid, 'Renee Pack', 'HD-92', 'https://iga.in.gov/legislative/2027/legislators/legislator_renee_pack_1', NULL, NULL, NULL),
  ('c496c1ad-5e14-4228-8c95-b097ec0cdda5'::uuid, 'Eva Rosberg', 'HD-93', 'https://iga.in.gov/legislative/2027/legislators/legislator_eva_rosberg_1', NULL, NULL, NULL),
  ('5dd4fa3d-3348-4158-8d77-3b804c095a18'::uuid, 'Cherrish Pryor', 'HD-94', 'https://iga.in.gov/legislative/2027/legislators/legislator_cherrish_pryor_990', NULL, NULL, NULL),
  ('9613e582-652f-43d3-a986-0d941d3d2599'::uuid, 'John Bartlett', 'HD-95', 'https://iga.in.gov/legislative/2027/legislators/legislator_john_bartlett_942', NULL, NULL, NULL),
  ('4357b09a-6018-4e61-9147-23a0a184fa67'::uuid, 'Gregory W Porter', 'HD-96', 'https://iga.in.gov/legislative/2027/legislators/legislator_gregory_porter_115', NULL, ARRAY['https://www.indianahousedemocrats.org/members/greg-porter', 'https://www.linkedin.com/in/greg-porter-336b942a/', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-porter', 'https://en.wikipedia.org/wiki/Greg_Porter']::text[], ARRAY['h96@iga.in.gov']::text[]),
  ('3b8cd30f-9602-4669-b93a-f8bc582aa4cd'::uuid, 'Justin Moed', 'HD-97', 'https://iga.in.gov/legislative/2027/legislators/legislator_justin_moed_908', NULL, ARRAY['https://www.indianahousedemocrats.org/members/justin-moed', 'https://www.linkedin.com/in/justin-moed-4365b53/', 'https://en.wikipedia.org/wiki/Justin_Moed', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-moed']::text[], ARRAY['h97@iga.in.gov']::text[]),
  ('be502033-c0b7-42b7-be14-5e41bdd4532f'::uuid, 'Robin Shackleford', 'HD-98', 'https://iga.in.gov/legislative/2027/legislators/legislator_robin_shackleford_1128', NULL, ARRAY['https://www.indianahousedemocrats.org/members/robin-shackleford', 'https://www.linkedin.com/in/robinshackleford/', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-shackleford', 'https://en.wikipedia.org/wiki/Robin_Shackleford']::text[], ARRAY['h98@iga.in.gov']::text[]),
  ('7427f323-978d-4f43-9c00-6cd976647f9b'::uuid, 'Vanessa J Summers', 'HD-99', 'https://iga.in.gov/legislative/2027/legislators/legislator_vanessa_summers_231', NULL, ARRAY['https://www.indianahousedemocrats.org/members/vanessa-summers', 'https://en.wikipedia.org/wiki/Vanessa_Summers', 'https://www.linkedin.com/in/vanessa-summers-95902b14b/', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-summers']::text[], ARRAY['h99@iga.in.gov']::text[]),
  ('8c12dbdc-8afa-409a-8681-928c2e23e93e'::uuid, 'Robert B Johnson', 'HD-100', 'https://iga.in.gov/legislative/2027/legislators/legislator_blake_johnson_1', NULL, ARRAY['https://www.indianahousedemocrats.org/members/blake-johnson', 'https://www.indianahousedemocrats.org/blake-johnson-need-help', 'https://www.linkedin.com/in/blake-johnson-31aa1510', 'https://www.facebook.com/RBlakeJohnson/', 'https://www.instagram.com/indyblakej/', 'https://en.wikipedia.org/wiki/Blake_Johnson']::text[], ARRAY['h100@iga.in.gov']::text[]),
  ('fb9b5604-3963-49de-bed7-3150903c146a'::uuid, 'Scott Houldieson', 'SD-1', 'https://iga.in.gov/legislative/2027/legislators/legislator_scott_houldieson_1', NULL, NULL, NULL),
  ('e8054d02-34c2-485b-b54a-47658cc269b7'::uuid, 'Lonnie Randolph', 'SD-2', 'https://iga.in.gov/legislative/2027/legislators/legislator_lonnie_randolph_160', NULL, NULL, NULL),
  ('e5a011bc-2107-4d33-a3d0-827cbacf9398'::uuid, 'Mark Spencer', 'SD-3', 'https://iga.in.gov/legislative/2027/legislators/legislator_mark_spencer_1', NULL, NULL, NULL),
  ('4b938d2b-2e54-4fbc-b048-5406968644d2'::uuid, 'Rodney Pol', 'SD-4', 'https://iga.in.gov/legislative/2027/legislators/legislator_rodney_pol_1', NULL, NULL, NULL),
  ('cf6383ed-241b-4cbd-a51d-8bfe2eefdd3c'::uuid, 'Ed Charbonneau', 'SD-5', 'https://iga.in.gov/legislative/2027/legislators/legislator_ed_charbonneau_919', NULL, NULL, NULL),
  ('a5a56f50-3d69-4aa2-9cd7-28dd92c1a50f'::uuid, 'Jay Starkey', 'SD-6', 'https://iga.in.gov/legislative/2027/legislators/legislator_jay_starkey_1', NULL, NULL, NULL),
  ('5d57215a-7a47-4650-9c7b-47ff41d6322b'::uuid, 'Brian Buchanan', 'SD-7', 'https://iga.in.gov/legislative/2027/legislators/legislator_brian_buchanan_1', NULL, NULL, NULL),
  ('254be2be-bda5-40c3-b4de-fc261c3327b6'::uuid, 'Mike Bohacek', 'SD-8', 'https://iga.in.gov/legislative/2027/legislators/legislator_mike_bohacek_1', NULL, NULL, NULL),
  ('25becdfe-46ec-4a8a-88ec-8c85eed418b5'::uuid, 'Ryan Mishler', 'SD-9', 'https://iga.in.gov/legislative/2027/legislators/legislator_ryan_mishler_801', NULL, NULL, NULL),
  ('275cabb1-7a15-4bcf-88b5-10469a721244'::uuid, 'David Niezgodski', 'SD-10', 'https://iga.in.gov/legislative/2027/legislators/legislator_david_niezgodski_1', NULL, NULL, NULL),
  ('9deb156e-8038-4dff-bae4-d3e4ff371681'::uuid, 'Gabrianna Gratzol', 'SD-11', 'https://iga.in.gov/legislative/2027/legislators/legislator_gabrianna_gratzol_1', NULL, NULL, NULL),
  ('8d0af843-f21e-4ce8-8f6f-415fc4838f22'::uuid, 'Blake Doriot', 'SD-12', 'https://iga.in.gov/legislative/2027/legislators/legislator_blake_doriot_1', NULL, NULL, NULL),
  ('07114859-90ed-4ce8-9a20-f5cbb81bd2e5'::uuid, 'Susan Glick', 'SD-13', 'https://iga.in.gov/legislative/2027/legislators/legislator_susan_glick_1048', NULL, NULL, NULL),
  ('162def26-1875-44f6-8f46-1ac8128ead01'::uuid, 'Tyler Johnson', 'SD-14', 'https://iga.in.gov/legislative/2027/legislators/legislator_tyler_johnson_1', NULL, NULL, NULL),
  ('f0fbc9f4-7db6-4afe-8dd4-f0daf711b1e0'::uuid, 'Julie McGill', 'SD-15', 'https://iga.in.gov/legislative/2027/legislators/legislator_julie_mcgill_1', NULL, NULL, NULL),
  ('3b65fd20-b548-4b7a-89b6-49ea5757218c'::uuid, 'Justin Busch', 'SD-16', 'https://iga.in.gov/legislative/2027/legislators/legislator_justin_busch_1', NULL, NULL, NULL),
  ('46069704-81a5-4f36-b4e5-9cb2441f7c5a'::uuid, 'Chris Parker', 'SD-17', 'https://iga.in.gov/legislative/2027/legislators/legislator_chris_parker_1', NULL, NULL, NULL),
  ('250a7ae0-f130-449e-9625-4c2d1512bbf6'::uuid, 'Stacey Donato', 'SD-18', 'https://iga.in.gov/legislative/2027/legislators/legislator_stacey_donato_1', NULL, NULL, NULL),
  ('fe897f7d-9eb0-4825-98ce-814caadcb476'::uuid, 'Blake Fiechter', 'SD-19', 'https://iga.in.gov/legislative/2027/legislators/legislator_blake_fiechter_1', NULL, NULL, NULL),
  ('4dcf4fa8-90f3-4717-9fa6-8e2fdbe9e602'::uuid, 'Scott Baldwin', 'SD-20', 'https://iga.in.gov/legislative/2027/legislators/legislator_scott_baldwin_1', NULL, NULL, NULL),
  ('cfa043c0-3be3-47b6-bc71-f61e77c678d2'::uuid, 'Tracey Powell', 'SD-21', 'https://iga.in.gov/legislative/2027/legislators/legislator_tracey_powell_1', NULL, NULL, NULL),
  ('d28881ad-377f-41dd-8da2-a1660d238119'::uuid, 'Natasha Baker', 'SD-22', 'https://iga.in.gov/legislative/2027/legislators/legislator_natasha_baker_1', NULL, NULL, NULL),
  ('8a3eb0a4-fa2a-4918-bf67-8d9ff22253f3'::uuid, 'Spencer Deery', 'SD-23', 'https://iga.in.gov/legislative/2027/legislators/legislator_spencer_deery_1', NULL, NULL, NULL),
  ('46652b6e-6439-4047-8616-0ec86460a2a3'::uuid, 'Brett Clark', 'SD-24', 'https://iga.in.gov/legislative/2027/legislators/legislator_brett_clark_1', NULL, NULL, NULL),
  ('5b09d9c2-ca04-4980-a6d6-6236ea0af802'::uuid, 'Mike Gaskill', 'SD-25', 'https://iga.in.gov/legislative/2027/legislators/legislator_mike_gaskill_1', NULL, NULL, NULL),
  ('96f697c8-8614-4bc3-b796-bcf02a0380a1'::uuid, 'Scott Alexander', 'SD-26', 'https://iga.in.gov/legislative/2027/legislators/legislator_scott_alexander_1', NULL, NULL, NULL),
  ('5c6cb815-dfae-4883-91cf-c6428c7e2444'::uuid, 'Jeff Raatz', 'SD-27', 'https://iga.in.gov/legislative/2027/legislators/legislator_jeff_raatz_1', NULL, NULL, NULL),
  ('868ca671-3b41-4a1e-96a0-a5e3ad1c945b'::uuid, 'Michael Crider', 'SD-28', 'https://iga.in.gov/legislative/2027/legislators/legislator_michael_crider_1130', NULL, NULL, NULL),
  ('1ebe7012-91e1-446f-be13-ced4e8c31e09'::uuid, 'Kristina Moorhead', 'SD-29', 'https://iga.in.gov/legislative/2027/legislators/legislator_kristina_moorhead_1', NULL, NULL, NULL),
  ('33e307e0-dc84-43c0-b842-de34268c206d'::uuid, 'Fady Qaddoura', 'SD-30', 'https://iga.in.gov/legislative/2027/legislators/legislator_fady_qaddoura_1', NULL, NULL, NULL),
  ('71ee4905-3eac-4b8b-8890-322edcad7517'::uuid, 'Kerry J Forestal', 'SD-31', 'https://iga.in.gov/legislative/2027/legislators/legislator_kerry_forestal_1', NULL, ARRAY['https://www.indy.gov/agency/marion-county-sheriffs-office', 'https://www.facebook.com/MarionCountySheriff/', 'https://twitter.com/MCSO_IN']::text[], ARRAY['ContactMCSO@indy.gov']::text[]),
  ('7ac75846-3990-45d0-b74a-b85d6d672f61'::uuid, 'Aaron Freeman', 'SD-32', 'https://iga.in.gov/legislative/2027/legislators/legislator_aaron_freeman_1', NULL, NULL, NULL),
  ('6b6368a1-354d-4f28-9232-a6ec70198ab8'::uuid, 'Greg Taylor', 'SD-33', 'https://iga.in.gov/legislative/2027/legislators/legislator_greg_taylor_976', NULL, ARRAY['https://indianasenatedemocrats.org/senator/s33/', 'https://www.linkedin.com/in/gregory-g-taylor-07570714/', 'https://indianasenatedemocrats.org/member/contact-taylor/', 'https://www.facebook.com/GregTylrz', 'https://x.com/sen_gregtaylor', 'https://en.wikipedia.org/wiki/Greg_Taylor_(politician)']::text[], ARRAY['s33@iga.in.gov']::text[]),
  ('3032d172-6b07-4c16-82d3-7e4f31f88375'::uuid, 'La Keisha Jackson', 'SD-34', 'https://iga.in.gov/legislative/2027/legislators/legislator_la_keisha_jackson_1', NULL, NULL, NULL),
  ('debcc50e-5de4-4208-82da-9e1a2b704ebc'::uuid, 'Michael Young', 'SD-35', 'https://iga.in.gov/legislative/2027/legislators/legislator_r_michael_young_645', NULL, NULL, NULL),
  ('326c5247-950b-407d-a10b-1116c49098f0'::uuid, 'Cyndi Carrasco', 'SD-36', 'https://iga.in.gov/legislative/2027/legislators/legislator_cyndi_carrasco_1', NULL, NULL, NULL),
  ('97c61094-b962-48b2-b6ef-de96b5f9bb7a'::uuid, 'Rodric D Bray', 'SD-37', 'https://iga.in.gov/legislative/2027/legislators/legislator_rodric_bray_1106', NULL, ARRAY['https://www.indianasenaterepublicans.com/bray', 'https://www.linkedin.com/in/rod-bray-63338316/', 'https://www.indianasenaterepublicans.com/contact-me-s37', 'https://en.wikipedia.org/wiki/Rodric_Bray', 'https://x.com/bray_rodric']::text[], ARRAY['Senator.Bray@iga.in.gov']::text[]),
  ('b27f2dd8-fb3c-4797-aed5-ea904768e915'::uuid, 'Greg Goode', 'SD-38', 'https://iga.in.gov/legislative/2027/legislators/legislator_greg_goode_1', NULL, NULL, NULL),
  ('6a7a36f8-2fa5-4e1b-bdc6-6df3b63a4ac4'::uuid, 'Jeffrey Ellington', 'SD-39', 'https://iga.in.gov/legislative/2027/legislators/legislator_jeff_ellington_1', NULL, NULL, NULL),
  ('5aa536e1-faaa-485c-b6d8-0e4d99d16361'::uuid, 'Shelli Yoder', 'SD-40', 'https://iga.in.gov/legislative/2027/legislators/legislator_shelli_yoder_1', NULL, ARRAY['https://indianasenatedemocrats.org/senator/s40/', 'https://www.linkedin.com/in/shelliyoder/', 'https://indianasenatedemocrats.org/member/contact-yoder/', 'https://www.facebook.com/Shellitg', 'https://x.com/SenatorYoder', 'https://www.instagram.com/senatoryoder/', 'https://en.wikipedia.org/wiki/Shelli_Yoder']::text[], ARRAY['s40@iga.in.gov']::text[]),
  ('2f768304-a6f6-4b5a-b41d-000727f225a1'::uuid, 'Michelle Davis', 'SD-41', 'https://iga.in.gov/legislative/2027/legislators/legislator_michelle_davis_1', NULL, NULL, NULL),
  ('38aa44f1-2579-44fb-b520-f055f2edfd70'::uuid, 'Jean Leising', 'SD-42', 'https://iga.in.gov/legislative/2027/legislators/legislator_jean_leising_136', NULL, NULL, NULL),
  ('c473defa-6492-4cf7-a7c1-5f9a836ab6ac'::uuid, 'Randy Maxwell', 'SD-43', 'https://iga.in.gov/legislative/2027/legislators/legislator_randy_maxwell_1', NULL, NULL, NULL),
  ('8f1088b4-48b5-40ed-95e6-16d8dabd2d33'::uuid, 'Eric A Koch', 'SD-44', 'https://iga.in.gov/legislative/2027/legislators/legislator_eric_koch_1', NULL, ARRAY['https://www.indianasenaterepublicans.com/koch', 'https://en.wikipedia.org/wiki/Eric_Koch_(politician)', 'https://www.indianasenaterepublicans.com/contact-me-s44', 'https://www.facebook.com/EricKochforIndiana/']::text[], ARRAY['Senator.Koch@iga.in.gov']::text[]),
  ('8af9732c-8050-4732-acdf-6e2c8ed6e30b'::uuid, 'Chris Garten', 'SD-45', 'https://iga.in.gov/legislative/2027/legislators/legislator_chris_garten_1', NULL, NULL, NULL),
  ('7c709450-21ee-41dd-9f45-08c860af7f5d'::uuid, 'Allissa Impink', 'SD-46', 'https://iga.in.gov/legislative/2027/legislators/legislator_allissa_impink_1', NULL, ARRAY[]::text[], ARRAY[]::text[]),
  ('1ea3c520-481e-4975-9fcb-ef1c508d680f'::uuid, 'Gary Byrne', 'SD-47', 'https://iga.in.gov/legislative/2027/legislators/legislator_gary_byrne_1', NULL, NULL, NULL),
  ('82bb4a77-7067-474f-a442-0b6c65988323'::uuid, 'Daryl Schmitt', 'SD-48', 'https://iga.in.gov/legislative/2027/legislators/legislator_daryl_schmitt_1', NULL, NULL, NULL),
  ('dfab8491-551f-4a3f-b76c-d220a9f4b23b'::uuid, 'James Tomes', 'SD-49', 'https://iga.in.gov/legislative/2027/legislators/legislator_james_tomes_1041', NULL, NULL, NULL),
  ('34f7e7f3-84f9-484e-be41-e3300c18f7f1'::uuid, 'Vaneta Becker', 'SD-50', 'https://iga.in.gov/legislative/2027/legislators/legislator_vaneta_becker_228', NULL, NULL, NULL);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0555_plan;
  IF n <> 150 THEN RAISE EXCEPTION 'CC_0555 pre: plan holds % rows, expected 150', n; END IF;
  -- each person is still the named holder of an Indiana legislative seat
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id AND x.full_name = p.name
   WHERE EXISTS (SELECT 1 FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
                   JOIN essentials.districts d ON d.id = o.district_id
                  WHERE och.politician_id = x.id AND lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER'));
  IF n <> 150 THEN RAISE EXCEPTION 'CC_0555 pre: % of 150 are the named sitting Indiana legislators', n; END IF;
  -- the arrays are still what this header records, or already carry this file's values on top (a re-run)
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE coalesce(x.urls, '{}') NOT IN (coalesce(p.prior_urls, '{}'), ARRAY[p.iga_page] || coalesce(p.prior_urls, '{}'))
      OR coalesce(x.email_addresses, '{}') NOT IN (coalesce(p.prior_emails, '{}'), ARRAY[p.email] || coalesce(p.prior_emails, '{}'));
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0555 pre: % rows changed since 2026-11-28 — re-measure before writing', n; END IF;
END $$;

UPDATE essentials.politicians x
   SET urls = ARRAY[p.iga_page] || coalesce(x.urls, '{}')
  FROM cc_0555_plan p
 WHERE x.id = p.politician_id
   AND NOT (p.iga_page = ANY (coalesce(x.urls, '{}')));

UPDATE essentials.politicians x
   SET email_addresses = ARRAY[p.email] || coalesce(x.email_addresses, '{}')
  FROM cc_0555_plan p
 WHERE x.id = p.politician_id AND p.email IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(x.email_addresses, '{}')) e WHERE lower(e) = p.email);

DO $$
DECLARE n int;
BEGIN
  -- 1. every legislator's first link is their iga.in.gov member page, and the page appears once
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE x.urls[1] = p.iga_page AND array_length(array_positions(x.urls, p.iga_page), 1) = 1;
  IF n <> 150 THEN RAISE EXCEPTION 'CC_0555: % of 150 lead with their iga.in.gov member page exactly once', n; END IF;

  -- 2. nothing removed or reordered: after the member page, urls are exactly the prior urls
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE x.urls[2:] IS DISTINCT FROM coalesce(p.prior_urls, '{}') AND NOT (cardinality(x.urls) = 1 AND coalesce(cardinality(p.prior_urls), 0) = 0);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0555: % rows lost or reordered a prior url', n; END IF;

  -- 3. the 54 carry their verified address exactly once (case-insensitive)
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE p.email IS NOT NULL AND (SELECT count(*) FROM unnest(x.email_addresses) e WHERE lower(e) = p.email) = 1;
  IF n <> 54 THEN RAISE EXCEPTION 'CC_0555: % of 54 carry their verified email exactly once', n; END IF;

  -- 4. emails: nothing removed, and nobody outside the 54 changed
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE NOT (coalesce(p.prior_emails, '{}') <@ coalesce(x.email_addresses, '{}'))
      OR (p.email IS NULL AND coalesce(x.email_addresses, '{}') IS DISTINCT FROM coalesce(p.prior_emails, '{}'));
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0555: % rows lost a prior email or changed without a verified one', n; END IF;

  -- 5. no party site was written as a profile link by this file
  SELECT count(*) INTO n FROM cc_0555_plan p WHERE p.iga_page NOT LIKE 'https://iga.in.gov/legislative/2027/legislators/legislator\_%';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0555: % member pages are not iga.in.gov member pages', n; END IF;

  RAISE NOTICE 'CC_0555 ok: 150 member pages, 54 verified emails, prior values intact';
END
$$;

COMMIT;
