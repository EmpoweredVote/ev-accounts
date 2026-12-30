-- CC_0634 — state offices won 2026-11-03: terms that begin 2026-12-01 to 2027-01-05 (ND MI NY IN LA IA MN WY FL RI, SD utilities).
--
-- NOT YET APPLIED. ▶ APPLY BEFORE 2027-01-01 UTC (4pm Pacific the day before). P1 refuses it from that day on.
-- 41 seats: 26 re-elected, 15 change hands. Seats change by date; nobody on screen moves when this runs.
--
-- WINNERS: the results recorded for the 2026-11-03 general election; "called", not certified. If a canvass reverses one, find
-- the term with source LIKE '%CC_0634'. DATES: each law or notice was opened and read on 2026-12-29; quoted in cc0634_rule.
-- NORTH DAKOTA is late: its law starts these terms on December 1. All five were re-elected, so no name was ever wrong.
-- MICHIGAN BOARDS: Scott, Tebay (MSU) and Pritchett, Tilley (State Board of Education) all sit now, so each keeps their own seat.
-- BEAU BAYH (Indiana) had politicians.is_active = false; set to true. Rollback: set it back to false.
-- KNOWN GAPS, NOT CHANGED: Klobuchar stays shown as U.S. Senator for Minnesota, and Gilchrist as Michigan lieutenant governor, until
--   a sourced end and successor are recorded.
--
-- OLD VALUES: every closed term is pinned by id in cc0634_plan; each had term_end NULL (P2). how_ended is only filled where NULL.
-- ROLLBACK: delete the office_terms rows whose source ends 'CC_0634'; set term_end NULL on the pinned terms (and how_ended
--   NULL); delete the office_swearing_in rows whose notes = 'CC_0634'.
--
-- @profile-decision: follow-up — 15 newcomers; no default photo: Don Haggar, Eli Savit, Eric Barlow, Helena Foulkes, John Atkins, Kim Ahern, Robert Short, Stephanie Hilferty, Zack Filipovich. Office contact details are owed for all of them
-- @incumbency-decision: no-effect — the election day 2026-11-03 stays covered by the same term for every person: old terms close
-- on 2026-11-30 or later, and every new term starts after the election

BEGIN;

CREATE TEMP TABLE cc0634_rule (k text PRIMARY KEY, term_start date, isodow int, basis text, authority text, src text) ON COMMIT DROP;
INSERT INTO cc0634_rule VALUES
  ('nd', DATE '2026-12-01', 2, 'statute', 'N.D.C.C. 44-01-03.1: these officers "shall qualify on the first day of December next succeeding their election and shall enter upon the discharge of the duties of their respective offices"', 'https://ndlegis.gov/cencode/t44c01.pdf'),
  ('mi', DATE '2027-01-01', 5, 'statute', 'Mich. Const. art. XI § 2: terms of elective state officers "shall begin at twelve o''clock noon on the first day of January next succeeding their election"', 'https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-Article-XI-2'),
  ('ny', DATE '2027-01-01', 5, 'statute', 'N.Y. Public Officers Law § 4(1): the term of an elective officer "shall commence on the first day of January next after his election, if the commencement thereof be not otherwise fixed by law"', 'https://www.nysenate.gov/legislation/laws/PBO/4'),
  ('in', DATE '2027-01-01', 5, 'statute', 'Ind. Code 4-5-1-1, 4-7-1-1 and 4-8.1-2-4: the individual elected "shall take office on January 1 following the individual''s election"', 'https://iga.in.gov/ic/2026/Title_4.html'),
  ('la', DATE '2027-01-01', 5, 'statute', 'La. R.S. 45:1161.1(C): commissioners "shall take office and begin their terms on the first day of January following election"', 'https://legis.la.gov/legis/Law.aspx?d=99804'),
  ('ia', DATE '2027-01-02', 6, 'statute', 'Iowa Code § 39.8: the term "shall commence on the first day of January following the election which is not a Sunday or legal holiday". January 1 is a legal holiday, so January 2', 'https://www.legis.iowa.gov/docs/code/39.8.pdf'),
  ('mn', DATE '2027-01-04', 1, 'statute', 'Minn. Const. art. VII § 7: the official year "commences on the first Monday in January in each year and all terms of office terminate at that time"', 'https://www.revisor.mn.gov/constitution/'),
  ('wy', DATE '2027-01-04', 1, 'statute', 'Wyo. Const. art. 6 § 17: state officers "shall enter upon their respective duties on the first Monday in January next following the date of their election, or as soon thereafter as may be possible"', 'https://wyoleg.gov/statutes/compress/title97.pdf'),
  ('fl', DATE '2027-01-05', 2, 'statute', 'Fla. Const. art. IV § 5(a): governor and cabinet members serve four years "beginning on the first Tuesday after the first Monday in January of the succeeding year"', 'https://www.flsenate.gov/Laws/Constitution'),
  ('ri', DATE '2027-01-05', 2, 'statute', 'R.I. Const. art. IV § 1: general officers hold office "for four (4) years from the first Tuesday of January next succeeding their election"', 'https://rilegislature.gov/riconstitution/Constitution/C04.aspx'),
  ('sd', DATE '2027-01-05', 2, 'statute', 'SDCL 49-1-2: each commissioner holds office six years "from the first Tuesday after the first Monday in January following his election"', 'https://sdlegislature.gov/api/Statutes/49-1-2.html?all=true');

CREATE TEMP TABLE cc0634_plan (k text, office_id uuid PRIMARY KEY, title text, old_term_id uuid, holder_id uuid, holder text,
  winner_id uuid UNIQUE, winner text, race_id uuid) ON COMMIT DROP;
INSERT INTO cc0634_plan VALUES
  ('nd', 'a9c867cf-371e-4ab6-af26-0a4c508d3a85', 'Attorney General', '7089764f-48e9-45b6-87ec-319f13561c83',
   '86a3a804-41ea-49c9-badd-0b48582df08e', 'Drew Wrigley', '86a3a804-41ea-49c9-badd-0b48582df08e', 'Drew Wrigley', '8b2c9dd0-50d1-4c3d-9e3d-19da6b8942df'),
  ('nd', '9049cdf1-3f53-469a-ad4b-e4a3f87be004', 'Commissioner of Agriculture', '257a4cf3-05fb-4c26-af61-f06a1767e6da',
   '809b474a-c5e8-4de0-97c2-25e266a608d9', 'Doug Goehring', '809b474a-c5e8-4de0-97c2-25e266a608d9', 'Doug Goehring', '45322f4b-86cb-4f8f-b93d-36d6ce7a9550'),
  ('nd', '9b30a22a-24d7-489a-9035-46945d718502', 'Public Service Commissioner', 'b70a0416-eb20-4f04-9a97-d41d5027db71',
   'b87cf714-7e4f-4057-8ba4-7a2a951a5c2b', 'Sheri Haugen-Hoffart', 'b87cf714-7e4f-4057-8ba4-7a2a951a5c2b', 'Sheri Haugen-Hoffart', '9737abe7-d821-4a8f-bcff-09bd6e6da1ec'),
  ('nd', '5fd38de4-2c16-4e6e-881d-db543699a01a', 'Secretary of State', 'b0af8aa5-34db-494a-b8f8-67b58d07d7ab',
   'd7cc7826-afd2-43fb-85b4-76c9aeccd1db', 'Michael Howe', 'd7cc7826-afd2-43fb-85b4-76c9aeccd1db', 'Michael Howe', '3b0e86a5-a0bb-4a5e-b985-738df06bed0c'),
  ('nd', 'b115d155-bf4c-4a38-9db3-3d1db9f180da', 'Tax Commissioner', '2cfe60a7-b646-4f80-a97c-153bfbf27ad6',
   '578a1beb-90b9-4204-b52f-572ab4b6dea2', 'Brian Kroshus', '578a1beb-90b9-4204-b52f-572ab4b6dea2', 'Brian Kroshus', '9658ece0-c137-4643-8952-9289e5fb9eb3'),
  ('in', '5b86a68f-e42a-4b79-bbf9-a3cb6ce94896', 'Comptroller', 'b72f59a3-f2b2-4c90-81aa-6b14a762bfd9',
   'b1e0cfeb-326d-4985-95a1-52e0f458f6bd', 'Elise M. Nieshalla', 'fcddc6fe-4ae7-4c22-970d-8022f59b4905', 'Jessica Bailey', '0f1bd30c-1cce-4a23-8ecd-a79c087171c6'),
  ('in', 'a700ee79-427e-44b5-a3d8-abab6ba77062', 'Secretary of State', 'c5ecdee1-5897-4b43-85cd-198a0510f1d4',
   '35269bd5-4f5b-42dc-8226-3a04c2f55b80', 'Diego Morales', 'd213077c-770a-4fcd-8e53-08133a8b7789', 'Beau Bayh', '1f66018e-0fa9-4719-8527-568e471c6369'),
  ('in', 'c72433ad-f67f-49da-8454-cae599301d5a', 'Treasurer', 'bd42bbc4-8c18-40a1-a877-e97f4c682fe7',
   '085e88aa-edfd-435e-90bb-d84c5912efde', 'Daniel Elliott', '085e88aa-edfd-435e-90bb-d84c5912efde', 'Daniel Elliott', '5bb5cb37-3508-49fa-a006-c8076ee83959'),
  ('la', '85601583-32e0-4ddd-b498-726c11e219da', 'Public Service Commissioner, District 1', 'ff98cb0c-46b9-40fe-bbd6-7759584752e7',
   '5a99a63c-88f8-4c68-8028-6bc254730134', 'Eric Skrmetta', '8be37b44-2f8a-48e6-8a3d-47cfacba80ac', 'Stephanie Hilferty', 'b8d6f575-fad0-431c-9382-a0bfadb50a50'),
  ('la', '72122f1f-3be9-4a9a-8083-e58837e16478', 'Public Service Commissioner, District 5', '2bbd569d-df25-4664-bf2d-6b5555c7fb67',
   'c3cfc26a-ef5c-493b-9b38-d4c4aea85d09', 'Foster Campbell', 'fa4abe6a-3786-49f6-8312-ae8b009abef4', 'John Atkins', 'e8585512-d377-434c-847c-0afc5ae5d97a'),
  ('mi', 'a5281741-c2b2-4aac-8293-66b96cc6dce0', 'Attorney General', '3b6742b3-3a86-400a-a23e-768aef973dca',
   '1ce5f060-da97-4d82-8441-e09994095c76', 'Dana Nessel', '0e47a4d8-85eb-466c-a96b-c043e2e82724', 'Eli Savit', '6834df00-1589-4c4b-b18f-d6544b479070'),
  ('mi', '68da5056-e5aa-4653-9a61-feb3e3f3b257', 'Governor', '9accc698-715c-4732-906c-de9f6111aeb0',
   'a4a239ad-98ab-4fa9-9d56-7781f46821a4', 'Gretchen Whitmer', '5d59648a-be0a-4a19-bb3d-344754a559ef', 'Jocelyn Benson', '57e00e18-c36c-475d-9489-8a56793d21c4'),
  ('mi', '791298e6-bbc0-4f4d-a6b4-cd4d741b470d', 'Michigan State University Trustee', '876637f1-4a24-410d-8f13-ba6a879f0abc',
   '07d5b626-484b-4e14-bc9e-f52f72ef7724', 'Brianna Scott', '07d5b626-484b-4e14-bc9e-f52f72ef7724', 'Brianna Scott', 'b433c891-6a30-4453-91a1-fa022b6fe99b'),
  ('mi', 'a17f7dfd-d74a-4a9c-89c9-bf0321e1ba45', 'Michigan State University Trustee', '6f24c945-6ed8-4bff-bf7c-5e39f691bc45',
   '1214b656-0173-4f7e-8e10-35a015b75114', 'Kelly Tebay', '1214b656-0173-4f7e-8e10-35a015b75114', 'Kelly Tebay', 'b433c891-6a30-4453-91a1-fa022b6fe99b'),
  ('mi', '971841d3-b324-4870-b9b5-e2db53391d1d', 'Secretary of State', 'b9e95794-a028-4d7a-9d8d-4060ee7c2341',
   '5d59648a-be0a-4a19-bb3d-344754a559ef', 'Jocelyn Benson', '312e77d1-8fc7-4a75-8731-2f252d72e2a4', 'Garlin Gilchrist', 'fcafc7ac-ccbf-42e6-b230-e0c330e45678'),
  ('mi', 'b46aa23a-be3d-4ab4-b680-00382bb82f36', 'State Board of Education Member', 'ff86771e-e7a1-4ab3-be14-6a35e95262a3',
   'c6d69d00-61ec-4ea9-9bf1-b6b01b4fc014', 'Judith Pritchett', 'c6d69d00-61ec-4ea9-9bf1-b6b01b4fc014', 'Judith Pritchett', 'c50d5e24-913d-48b0-ad52-ca32df0bcbf5'),
  ('mi', '548e8026-f0d4-47fb-9288-15dc7e04b178', 'State Board of Education Member', 'de15634d-3271-409b-be6f-d2ebc6551aa4',
   '1a7b4fdd-5127-421e-b100-87113424d87a', 'Tiffany Tilley', '1a7b4fdd-5127-421e-b100-87113424d87a', 'Tiffany Tilley', 'c50d5e24-913d-48b0-ad52-ca32df0bcbf5'),
  ('ny', 'ac3d6525-46d9-43a7-8005-112330f11c9f', 'Attorney General', '75beab3c-1eff-4948-aa83-7cdae77baebe',
   '406dd9be-a751-4685-a946-44806bd01548', 'Letitia James', '406dd9be-a751-4685-a946-44806bd01548', 'Letitia James', 'b6881c5e-7767-4049-9647-bea94136eadf'),
  ('ny', '6593095f-6628-451e-97a2-5bf3efcd6a26', 'Comptroller', '07664964-5319-4ac4-929a-8d769d0acbdc',
   '8f5b07af-7932-49d4-9164-6277781a541e', 'Thomas DiNapoli', '8f5b07af-7932-49d4-9164-6277781a541e', 'Thomas DiNapoli', '7af51689-fe31-4b7d-8621-c3e199b0c02d'),
  ('ny', '2aafa674-b590-4bfb-b573-d620027467ab', 'Governor', '75811a54-bea8-408a-b2e1-fd6166206bd7',
   '90369b67-99c3-4e29-9f6c-8529350cf1eb', 'Kathy Hochul', '90369b67-99c3-4e29-9f6c-8529350cf1eb', 'Kathy Hochul', '91841ab8-7bc8-4e2a-aee8-183968582756'),
  ('ia', '19a5a6ac-748f-4de7-895e-a96e15feefc1', 'Secretary of Agriculture', 'e4b2244c-21ed-4b5f-bfd3-6df760ed8d07',
   'aa14b38b-df1b-4b9e-b6cb-080a322a5a93', 'Mike Naig', 'aa14b38b-df1b-4b9e-b6cb-080a322a5a93', 'Mike Naig', 'f190a90a-1e31-43fe-a348-28c8111aca2f'),
  ('ia', '0bec374b-a5c4-404f-b9a1-eac2b9aaed39', 'Secretary of State', 'e8f13fb3-7c8f-4eda-904c-f020d8db4f28',
   'e9d4ee27-3f0d-487e-b68f-3c5510999834', 'Paul Pate', 'e9d4ee27-3f0d-487e-b68f-3c5510999834', 'Paul Pate', 'd99ece48-fbbd-40d0-9a0a-8d33ef073bc4'),
  ('ia', '2b425609-2b7d-4974-a6d3-38a59df54d38', 'Treasurer', '2c012c5d-73a4-4715-85ca-c8220a62f6ac',
   'e13dabd3-ccff-4164-96a7-ecf2444d62c7', 'Roby Smith', 'e13dabd3-ccff-4164-96a7-ecf2444d62c7', 'Roby Smith', 'f8acf5e0-93d7-4fa2-89d9-7ce048be70de'),
  ('mn', 'a2cb5ff8-4a75-4563-b346-cdde981b710d', 'Attorney General', '6104f0cc-e001-4c5a-bea7-af540bccd540',
   '9b7310b5-d12f-419d-af87-6ad834a1055a', 'Keith Ellison', '9b7310b5-d12f-419d-af87-6ad834a1055a', 'Keith Ellison', '5ad70e08-a617-4b65-a472-5747e62ee207'),
  ('mn', '73fc9ecc-3b0b-445e-898a-1d51b9846d32', 'Governor', '855e4e8e-0129-4fe3-86ce-e5b68449c905',
   'd9b4d757-aa43-458d-9ecc-973338bceee4', 'Tim Walz', '3d51cca6-7206-413b-ab8d-3199a58a6767', 'Amy Klobuchar', 'ea27f584-6b4c-4855-aeda-ebde153febd6'),
  ('mn', '186e84b2-0798-43cf-88a3-0fde73138dff', 'Secretary of State', 'f75e9f28-db18-4270-a486-7edc67513fda',
   'd95b4426-cd5e-4970-a46e-ae9b7ee16012', 'Steve Simon', 'd95b4426-cd5e-4970-a46e-ae9b7ee16012', 'Steve Simon', '14bd960f-3406-4e0a-b2db-dfca39e3c882'),
  ('mn', '94705dc6-a030-466c-8bd5-21383e79f865', 'State Auditor', 'd6d4a293-a88c-4396-9d37-d65ac6e7b501',
   'cc73b642-f01e-4fa4-b681-aa25482f655f', 'Julie Blaha', 'ac4bc067-4ee3-4ece-a550-c9f0e3e99626', 'Zack Filipovich', '48f875ae-bcf2-47fa-8974-aa69bf2c22eb'),
  ('wy', '409b15ad-4c4f-44ad-b656-5345b9ed6d8a', 'Governor', '6f7b00ac-0129-4dec-a1ac-5739003e6ca7',
   '163b9f2f-8170-4d5a-947d-ef5a3c8fb4c8', 'Mark Gordon', '057881ca-f360-49c9-abfb-467a8b54b698', 'Eric Barlow', '901546a0-6a2b-4878-9cd9-f123519b7746'),
  ('wy', '130a2bc0-1c93-4424-96e5-949b509d3320', 'Secretary of State', '76fc14d5-4880-456e-9814-50f95e756980',
   'b503b679-773a-4eee-9c16-e73bff1a723f', 'Chuck Gray', '017c9bc4-bcdb-4f7b-9efa-f449b8e34d8f', 'Robert Short', '6deb1b2c-1883-486c-a5f8-64c6768b19e4'),
  ('wy', 'bcae8ef6-f567-4de8-b6c5-7c9cbe3ada01', 'State Auditor', 'b4bdcb96-d950-4116-b586-9dd8759cdafa',
   '0d8a830f-73f7-4537-8804-828640e93dd7', 'Kristi Racines', '0d8a830f-73f7-4537-8804-828640e93dd7', 'Kristi Racines', 'd923ff79-be17-46f8-924f-8c86c0752d67'),
  ('wy', '6ec2bf63-5da2-460b-b216-633e3a92c913', 'Treasurer', '2911ef73-7444-40f0-a084-f7358694a43c',
   '2fd0ec31-7193-451a-90aa-1754aba860cb', 'Curt Meier', '2fd0ec31-7193-451a-90aa-1754aba860cb', 'Curt Meier', '1b13c235-c407-4a7a-9a04-9defbca0cc0a'),
  ('fl', '9e399ee2-5270-4877-9941-f0cd30235ace', 'Attorney General', 'c60c7e59-38f8-4458-b8c7-a055e8849bff',
   '2e0915c5-45d7-48de-ae59-04bcd6bda1f7', 'James Uthmeier', '2e0915c5-45d7-48de-ae59-04bcd6bda1f7', 'James Uthmeier', '07103be1-7bf3-4704-9845-1ebd6fa7c4a6'),
  ('fl', '3e261b17-6b04-49a2-af95-55174347e19c', 'Chief Financial Officer', '849ccfd9-5ca8-49e7-8d5a-57e7eeea681a',
   '8c7b61e3-709d-42f5-acf1-0c6a7e328f0a', 'Blaise Ingoglia', '8c7b61e3-709d-42f5-acf1-0c6a7e328f0a', 'Blaise Ingoglia', '51bd5e04-6917-4802-9c40-bbf06fdf9900'),
  ('fl', '27a68681-feb2-4171-b6da-5d1bfc2ddba3', 'Commissioner of Agriculture and Consumer Services', 'ddf87a1a-dca6-4e70-8c2c-169f0590144c',
   'ceec3073-5be9-44dc-8eb7-4e88f706a259', 'Wilton Simpson', 'ceec3073-5be9-44dc-8eb7-4e88f706a259', 'Wilton Simpson', 'a9e76b1e-6836-49d6-8784-be22f07c1aab'),
  ('fl', 'e2dd77a5-604e-4537-8fe7-5b74f0cbc1d6', 'Governor', 'ac099dc7-5c8f-40f7-8207-164042a332c8',
   '358d0829-8d2b-46ea-9af2-251f48960014', 'Ron DeSantis', '13972902-fa8a-4ebc-91f6-b451db77c7d1', 'Byron Donalds', '24aa6105-a3c6-49a5-b424-15d9814f3801'),
  ('ri', 'ec794af6-bbb1-4d54-82ae-67cdcdc457ae', 'Attorney General', 'c9b2c3bf-7bcd-441f-aabd-2cb4cc354f00',
   '62e2f297-b1b6-46f2-8106-46d3184f1a2d', 'Peter Neronha', 'ef9e3c00-1d7c-45fa-a972-e6145fb13a5a', 'Kim Ahern', '3d4ea905-bdc8-4fc0-a864-712b16c17c20'),
  ('ri', '75bfe876-3cc1-4ba7-bbfd-f18d3b06ab76', 'Governor', '4a9ddb31-3d30-47a9-90f4-6e3c564bc4ba',
   '125d1783-6548-496c-9499-fbd79a0e4a4e', 'Dan McKee', '0f129b47-3ef0-405f-89c4-70b3c697b079', 'Helena Foulkes', 'bbbb10f1-9a50-489e-b62a-41b672b23a48'),
  ('ri', '8799c407-3d10-4e69-9322-be04c976f293', 'Lieutenant Governor', '5de421c7-4f27-4987-8173-fc9d4206c38f',
   '8dfb13d5-f590-4afb-a00d-58c477f39b94', 'Sabina Matos', '8dfb13d5-f590-4afb-a00d-58c477f39b94', 'Sabina Matos', '389114b2-acb9-4992-8b62-c459c23ddb0c'),
  ('ri', '6d0f16b7-88f0-4bf6-b23f-2b3b65582da9', 'Secretary of State', '03fb6964-7102-4349-9d01-163a71744ce0',
   '8df7ff47-c5f1-4ba1-82dc-1e8f6abdc753', 'Gregg Amore', '8df7ff47-c5f1-4ba1-82dc-1e8f6abdc753', 'Gregg Amore', 'c867175c-2861-47cb-8768-f9ffa390e619'),
  ('ri', 'b4ffba0d-e20a-4367-8b88-222c0e8496a4', 'Treasurer', '07644811-4967-402d-bf38-e3e5a6f23c56',
   '95ee890b-81c3-4376-972c-ac474e5a95fe', 'James Diossa', '95ee890b-81c3-4376-972c-ac474e5a95fe', 'James Diossa', '1deb840a-f113-434c-a8e0-d8294b18037f'),
  ('sd', '891cfe4a-3e1d-44d1-a47d-e3bdc0837b99', 'Public Utilities Commissioner', '7df53f7b-12e4-4ac1-bb66-9d127d418f16',
   '5b1ef682-8f67-4246-9f61-6badf74e0676', 'Gary Hanson', '6ec8a970-24da-4d61-a783-ccba65796fd2', 'Don Haggar', 'fc7e3fbe-f7ed-449b-af99-f129aa0af14c');

CREATE TEMP TABLE cc0634_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.office_swearing_in) AS dates,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT old_term_id FROM cc0634_plan)) AS other_terms_md5;

DO $p$
DECLARE bad text;
BEGIN
  -- P1 — early enough that the seats change on the calendar.
  IF CURRENT_DATE >= DATE '2027-01-01' THEN
    RAISE EXCEPTION 'CC_0634 P1: today is %. This file had to run before 2027-01-01; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is unflagged, held today by the pinned person under the pinned open term, with no other term scheduled.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.holder, '; ') INTO bad FROM cc0634_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.office_id = o.id AND t.politician_id = s.holder_id AND t.term_end IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.holder
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.holder_id
      WHERE o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant)
      OR EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0634 P2: not in the state this file records: %', bad; END IF;

  -- P3 — the winner is still the recorded winner of the pinned race, under the pinned name.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.winner, '; ') INTO bad FROM cc0634_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id
       JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
       JOIN essentials.offices ro ON ro.id = r.office_id
       JOIN essentials.offices o ON o.id = s.office_id AND o.district_id = ro.district_id AND o.title = ro.title
       JOIN essentials.politicians p ON p.id = rc.politician_id AND p.full_name = s.winner
      WHERE rc.race_id = s.race_id AND rc.politician_id = s.winner_id AND rc.result = 'won'
        AND (o.id = ro.id OR (r.seats > 1 AND s.holder_id = s.winner_id)));
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0634 P3: not the recorded winner: %', bad; END IF;

  -- P4 — each date falls on the weekday its law names.
  SELECT string_agg(k || ' ' || term_start, '; ') INTO bad FROM cc0634_rule WHERE extract(isodow FROM term_start) <> isodow;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0634 P4: wrong weekday: %', bad; END IF;
END
$p$;

-- Beau Bayh's person row was archived (is_active false). An archived holder is dropped from address search.
UPDATE essentials.politicians SET is_active = true WHERE id = 'd213077c-770a-4fcd-8e53-08133a8b7789' AND full_name = 'Beau Bayh' AND NOT is_active;

INSERT INTO essentials.office_swearing_in (office_id, election_date, swearing_in_date, basis, authority, source, notes)
SELECT s.office_id, DATE '2026-11-03', r.term_start, r.basis, r.authority, r.src || ' (read 2026-12-29)', 'CC_0634'
  FROM cc0634_plan s JOIN cc0634_rule r USING (k);

SELECT s.k, s.title, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.winner_id, p_term_start => r.term_start,
         p_source => 'Elected 2026-11-03 (recorded as called). Term start: ' || r.authority || ' — ' || r.src || ', read 2026-12-29. CC_0634',
         p_how_started => 'elected', p_how_ended_prev => 'term_expired', p_allow_reelection => (s.holder_id = s.winner_id))
  FROM cc0634_plan s JOIN cc0634_rule r USING (k);

DO $v$
DECLARE n bigint; m text; b record; bad text;
BEGIN
  SELECT * INTO b FROM cc0634_before;

  -- V1 — through the views a voter's page uses: each winner is next from their date, or already current where the date has passed.
  SELECT string_agg(s.k || ' ' || s.title, '; ') INTO bad FROM cc0634_plan s JOIN cc0634_rule r USING (k)
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.winner_id AND p.is_active)
      OR CASE WHEN r.term_start > CURRENT_DATE
           THEN NOT EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id AND nx.politician_id = s.winner_id AND nx.term_start = r.term_start)
           ELSE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder h JOIN essentials.office_terms t ON t.office_id = h.office_id AND t.politician_id = h.politician_id AND t.term_start = r.term_start
                             WHERE h.office_id = s.office_id AND h.politician_id = s.winner_id) END;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0634 V1: winner not shown or archived: %', bad; END IF;

  -- V2 — each old term ends the day before.
  SELECT count(*) INTO n FROM cc0634_plan s JOIN cc0634_rule r USING (k) JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.term_end = r.term_start - 1;
  IF n <> 41 THEN RAISE EXCEPTION 'CC_0634 V2: % of 41 old terms close the day before', n; END IF;

  -- V3 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0634 V3: the current-holder map changed; this file must move nobody today'; END IF;

  -- V4 — +41 terms, +41 dates, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 41 THEN RAISE EXCEPTION 'CC_0634 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in;
  IF n <> b.dates + 41 THEN RAISE EXCEPTION 'CC_0634 V4: office_swearing_in went % -> %', b.dates, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT old_term_id FROM cc0634_plan) AND t.source NOT LIKE '%. CC_0634' OR t.source IS NULL AND t.id NOT IN (SELECT old_term_id FROM cc0634_plan);
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0634 V4: a term outside these 41 seats changed'; END IF;

  RAISE NOTICE 'CC_0634 OK: 41 terms written (5 already begun, same person); nobody moved today';
END
$v$;

COMMIT;
