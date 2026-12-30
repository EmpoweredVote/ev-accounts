BEGIN;

-- =============================================================================
-- CA_0859: 12 bodies in Missouri, Alaska, Maryland, Idaho, South Dakota and Kentucky, and 15 federal officers: when each official first took the seat they hold now, 24 seats with a new holder
-- =============================================================================
-- Created 2026-12-30. Steward slot CA_0859.
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling 2026-12-28; backend/src/lib/officeSince.ts).
-- Bodies: Aberdeen, Ada County, Brown County, Greene County, Lexington-Fayette Urban County Government, Municipality of Anchorage, Somerset County Public Schools, Springfield, Springfield R-XII School District, St. Mary's County, Town of Leonardtown, United States Federal Government. 142 officials.
--   Evidence per person: backend/data/office-since/2026-12-30-mo-ak-md-id-sd-ky-federal-check.json
-- 1. 78 terms with no start get one. OLD VALUES: term_start NULL, start_precision unknown. 56 starts are not touched.
--    2 stored starts corrected, old -> new:
--     Jan M. Bennetts (Ada County): 2014-01-01 year -> 2014-11-04 day
--     Elizabeth Mahn (Ada County): 2019-01-01 year -> 2019-01-14 day
-- 2. 5 seats changed hands already. OLD VALUES: the outgoing term had term_end NULL and how_ended NULL, is_vacant false.
--     Greene County, Sheriff: Jim Arnott -> Jason Johnson (2026-08-18)
--     Municipality of Anchorage, School Board Member, Seat D: Paul McDonogh -> Lori Rucksdashel (2026-12-17)
--     St. Mary's County, President, Board of County Commissioners: James R. Guy -> Roy H. Alvey (2026-12-07)
--     St. Mary's County, Commissioner, District 3: Mike Alderson, Jr. -> John E. O'Connor (2026-12-07)
--     St. Mary's County, Commissioner, District 2: Michael L. Hewitt -> Tom Phelan (2026-12-07)
-- 3. 19 people take office in January 2027, stored now: the seat changes by itself on the day. OLD VALUES: as in 2.
--     Somerset County Public Schools, School Board Member (District 1): Andrew S. Gleason -> Valentina Downing (2027-01-01)
--     Somerset County Public Schools, School Board Member (District 3): William J. McInturff, Jr. -> James White, Jr. (2027-01-01)
--     Somerset County Public Schools, School Board Member (District 5): John Atwell Robertson -> Ron Purnell (2027-01-01)
--     Ada County, Commissioner, District 1: Ryan Davidson -> Kelceymarie Warner (2027-01-11)
--     Ada County, Treasurer: Elizabeth Mahn -> Todd Christensen (2027-01-11)
--     Ada County, Coroner: Richard D. Riffle -> Dotti Owens (2027-01-11)
--     Brown County, Sheriff: Dave Lunzman -> Robert L. Weinmeister (2027-01-04)
--     Lexington-Fayette Urban County Government, Council Member, District 3: Tom Eblen -> Griffin VanMeter (2027-01-04)
--     Lexington-Fayette Urban County Government, Council Member, District 4: Emma Curtis -> Brenda Monarrez (2027-01-04)
--     Lexington-Fayette Urban County Government, Council Member, District 5: Liz Sheehan -> Stephenie Hoelscher (2027-01-04)
--     Lexington-Fayette Urban County Government, Council Member, District 6: Lisa Higgins-Hord -> Tina Bryson (2027-01-04)
--     Lexington-Fayette Urban County Government, Council Member, District 10: Dave Sevigny -> Chris Woodall (2027-01-04)
--     Lexington-Fayette Urban County Government, Council Member, District 11: Jennifer Reynolds -> Cassandra Vogl (2027-01-04)
--     Lexington-Fayette Urban County Government, Constable, District 1: Andrea Welker -> Robert Miller (2027-01-04)
--     Lexington-Fayette Urban County Government, Magistrate, District 2: Lisa Moore Fath -> Karen Summers (2027-01-04)
--     Lexington-Fayette Urban County Government, Fiscal Court Commissioner, District 1: Brian Miller -> Perry Scott Gibson (2027-01-04)
--     Lexington-Fayette Urban County Government, Fiscal Court Commissioner, District 2: Alayne White -> Elizabeth Ann Hatfield (2027-01-04)
--     Lexington-Fayette Urban County Government, Fiscal Court Commissioner, District 3: David Lowe -> Chance M. E. McNamara (2027-01-04)
--     Lexington-Fayette Urban County Government, Council Member, At-Large: Chuck Ellinger II -> Stephanie Spires (2027-01-04)
-- 4. 2 people get an earlier row in front of the stored one, which is not touched:
--     Rosalind A. Bryant (Lexington-Fayette Urban County Government): 2020-01-01 year, up to the day before 2023-01-01
--     Lisa Moore Fath (Lexington-Fayette Urban County Government): 2019-01-07 day, up to the day before 2023-01-01
-- 5. Two cabinet offices existed twice. Todd Blanche is Attorney General since 2026-08-10, no longer acting: his term moves from "Acting Attorney General" 459f437f-7e24-45d1-b44a-d2f4d9946ddf
--    to "Attorney General" 26ebd35a-6176-47f1-a924-bd88e85307dd (empty since Bondi, 2026-04-02). Markwayne Mullin's term moves from Homeland Security 1ef6ebee-bd59-4ed4-86c0-7b43b676ef34
--    to f3d8e3af-086b-4901-8ac6-12fe9f9fcc28 (Noem's; vacant_since 2025-01-20 cleared). The two emptied offices are deleted: same district 9f9fa768-bf91-45b7-afd0-a85c9dfd69c4 and the
--    same chamber as their twin (e6d2400b-7af1-4172-954c-ba0895f1d483; bf3a3afc-43e6-44d6-932c-d3193257116e), description NULL, not vacant, nothing else refers to them.
-- 6. race_candidates.is_incumbent corrected: none.
-- Not established, still blank: Patty VanMeter (Brown County), Rob Ronayne (Aberdeen), Alan Johnson (Aberdeen), Chrysanthia Carr-Seals (Lexington-Fayette Urban County Government).
-- Rules used: the first day fixed by law or charter for a November winner (each quoted in the evidence file); an appointee counts from the appointment or oath; an acting spell does not count.
--   A break in service of more than 60 days restarts the count. A new district number is a new seat.
--   Supreme Court justices count from the judicial oath, as the Court does. Members of the House count unbroken service, as migration 1536 does.
--   Anchorage: the 2022 map changed district lines, not the seat letters.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0859: '; set term_start and start_precision back to old_start and old_precision in ca_0859_starts; for the outgoing people set term_end and how_ended to NULL;
--   recreate the two offices in 5 and point the two terms back at them; delete the 24 new politicians (source ends '(CA_0859)'); cut every source at ' | CA_0859'.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @duplicate-pair: ae4d08d2-71c8-4861-b418-8c981d78d13d|59823fe7-c247-53c2-b29c-408e86705b53
-- @duplicate-pair: cfa073a3-70af-4552-ae30-7c3236137cf0|59823fe7-c247-53c2-b29c-408e86705b53
-- @duplicate-pair: 0acea6a3-2323-5423-a922-f5a71a0e9660|0401da2b-e24b-5d1b-a360-92c131d2259f
-- @duplicate-pair: 6b95b80c-22bd-4176-8346-4c5459b5a090|0401da2b-e24b-5d1b-a360-92c131d2259f
-- @profile-decision: follow-up — Jason Johnson, Lori Rucksdashel, Roy H. Alvey, John E. O'Connor, Tom Phelan, Valentina Downing, James White, Jr., Ron Purnell, Kelceymarie Warner, Todd Christensen, Dotti Owens, Robert L. Weinmeister, Griffin VanMeter, Brenda Monarrez, Stephenie Hoelscher, Tina Bryson, Chris Woodall, Cassandra Vogl, Robert Miller, Karen Summers, Perry Scott Gibson, Elizabeth Ann Hatfield, Chance M. E. McNamara, Stephanie Spires; and  for the new office
-- =============================================================================

CREATE TEMP TABLE ca_0859_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0859_starts VALUES
  ('9a979233-21a2-48ba-9295-8ca41da8a8c0', '06b1713c-f06e-4567-be6a-eb0283f7327e', '94894648-2857-4dda-9e35-6c1d5a4a203a', 'Heather Hardinger', NULL, 'unknown', NULL, '2021-04-19', 'day', 'elected', 'ky3.com/2021/04/20/new-springfield-city-council-members-sworn-in/; sbj.net/stories/new-returning-council-members-sworn-in,73835'),
  ('7b1d6740-4655-409d-8c40-58990391d950', 'c9b6d933-17a0-4f97-81e0-3b8f49d05f85', '61bb2565-ee51-4c36-b406-ea15bc367edf', 'Craig Hosmer', NULL, 'unknown', NULL, '2013-04-08', 'day', 'elected', 'springfieldmo.gov/ArchiveCenter/ViewFile/Item/3952; springfieldmo.gov/Archive/ViewFile/Item/3987'),
  ('93db2adf-458d-45e3-b9fc-bb5807d57cf2', '12f957fb-08e5-4443-9bcc-582b049ff4f5', '5ce7c50f-5083-42a0-92ad-c08ded83d37e', 'Callie Carroll', NULL, 'unknown', NULL, '2023-04-17', 'day', 'elected', 'ksmu.org/news/2023-04-18/springfield-city-council-swears-in-newly-elected-members-after-campaign-finance-questioned; sbj.net/stories/out-of-the-park-departing-council-members-reflect-on-wins-whiffs-and-future-seasons,84260'),
  ('dfa85cd9-2182-4491-90cc-e1a751dd095b', 'd18c04e4-98cb-48b6-bd0a-4f15f2f92ef4', '1e8c8077-520d-42c1-8396-7170cc004cbe', 'Derek Lee', NULL, 'unknown', NULL, '2023-04-17', 'day', 'elected', 'ksmu.org/news/2023-04-18/springfield-city-council-swears-in-newly-elected-members-after-campaign-finance-questioned; sbj.net/stories/out-of-the-park-departing-council-members-reflect-on-wins-whiffs-and-future-seasons,84260'),
  ('ef6638da-3315-4a75-a385-e8319e24b0dd', 'd01ea1a5-c39a-42c4-8481-61b00984b72f', '883c49b0-6da1-4de8-a54c-38709015a6a4', 'Monica Horton', NULL, 'unknown', NULL, '2022-04-18', 'day', 'appointed', 'sbj.net/stories/new-council-member-calls-her-zone-heart-and-soul-of-springfield,78968; sbj.net/stories/springfield-city-council-fills-vacant-seat,78863'),
  ('d96e193a-8cad-4ef1-81b7-b627ab340e4d', '963f323f-585e-408c-aee8-fbdd0850980f', 'f77d7d5c-42f7-4b12-ba59-e40c72670dae', 'Abe McGull', NULL, 'unknown', NULL, '2019-04-18', 'day', 'elected', 'springfieldmo.gov/ArchiveCenter/ViewFile/Item/4062; sgfcitizen.org/government/elections/filing-for-springfield-city-council-elections-closes-with-4-contested-races/'),
  ('7d2c595b-8de0-4e04-ad74-f0e6c853cc96', '5e9fe7ff-167e-483a-8eea-fc1d5d43efea', 'ebfa9a67-e670-41db-9045-73a57ba7a08d', 'Brandon Jenson', NULL, 'unknown', NULL, '2023-04-17', 'day', 'elected', 'ksmu.org/news/2023-04-18/springfield-city-council-swears-in-newly-elected-members-after-campaign-finance-questioned; sbj.net/stories/out-of-the-park-departing-council-members-reflect-on-wins-whiffs-and-future-seasons,84260'),
  ('9dd91f86-2c55-4660-9198-7f7bc7c12819', '22c2450c-7df5-40cc-b68c-7b31375dd1b0', '08f6f413-50cd-462f-8426-fc0a0cdd86cb', 'Bruce Adib-Yazdi', NULL, 'unknown', NULL, '2025-04-21', 'day', 'elected', 'ksmu.org/news/2025-04-21/new-mayor-council-sworn-in-for-springfield; 933kwto.com/new-springfield-mayor-and-council-members-sworn-in/'),
  ('cc2f64ab-82b2-4829-a97c-de19f13191d6', 'e96d7f56-b798-4ad2-b469-78646b83e040', '4372bc60-6fe6-4161-afd6-0557e99ed2bd', 'Jeff Schrag', NULL, 'unknown', NULL, '2025-04-21', 'day', 'elected', 'ksmu.org/news/2025-04-21/new-mayor-council-sworn-in-for-springfield; ky3.com/2025/04/22/springfield-mayor-jeff-schrag-elected-councilmembers-swear-their-new-roles/'),
  ('ceb298c9-fb00-4f90-b9fc-681d102a5cda', 'e1327b6b-e767-414a-aab2-b5c5d1816d54', '87045260-75d9-433d-b4bf-e6a95ca559c4', 'Shurita Thomas-Tate', NULL, 'unknown', NULL, '2020-01-01', 'year', 'elected', 'sbj.net/stories/with-two-incumbents-running-unopposed-no-sps-board-election-required-in-april,102474; sgfcitizen.org/schools/k12-education/school-board-member-thomas-tate-will-seek-re-election-despite-expected-attack-ads-i-know-its-'),
  ('f3ad41b2-9696-494b-a3c9-9f0bf66e1edb', '2875f76f-23f3-45bf-bfe3-9eeeca09c945', '6249d157-0200-43d3-845b-8dc3c7630ca4', 'Maryam Mohammadkhani', NULL, 'unknown', NULL, '2021-04-01', 'month', 'elected', 'ky3.com/2021/04/07/maryam-mohammadkhani-scott-crise-danielle-kincaid-win-election-for-springfield-school-board/; sgfcitizen.org/schools/springfield-school-board-chooses-new-officers/'),
  ('5fc0f35f-23f1-4d44-86cd-ac3b33a80949', 'b7b27780-7c13-42cd-beac-64b0595a638b', 'ad09ef81-9a19-4b6a-a4c2-f4fcf01885d6', 'Danielle Kincaid', NULL, 'unknown', NULL, '2021-04-01', 'month', 'elected', 'ky3.com/2021/04/07/maryam-mohammadkhani-scott-crise-danielle-kincaid-win-election-for-springfield-school-board/; sgfcitizen.org/government/elections/who-is-danielle-kincaid-springfield-school-board-candidate-profile/'),
  ('5c9acab2-2dc1-455e-9841-bfdf3068ff31', '7519c4f2-77ed-4ad0-a0dc-9495080c61db', 'e7d5b5c4-b1d2-442b-a570-d46699d8fe52', 'Gail Smart', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'sgfcitizen.org/schools/k12-education/springfield-school-board-picks-new-president-welcomes-new-members/; sbj.net/stories/sps-board-elects-new-leaders,99338'),
  ('b49a2089-1225-4c35-b813-25ea98041f73', '497fae93-69ec-47f7-bfb8-42ccdc92e0a1', '3901e60f-1706-4b86-8b6c-35e1121c46b0', 'Susan Provance', NULL, 'unknown', NULL, '2024-04-09', 'day', 'elected', 'sbj.net/stories/sps-board-elects-kincaid-as-president-brunner-as-vice-president,94737; ksmu.org/news/2024-04-02/city-elections-2024-here-are-results-from-springfields-april-2-ballot-as-voters-elect-three-women-to-boar'),
  ('435b8156-e08a-44ff-8d78-6621b8f2a4e9', '8551b594-fce3-4d93-9d8a-9d9eb9375ce5', '0b999124-14de-49c9-b933-17affc6164b4', 'Judy Brunner', NULL, 'unknown', NULL, '2023-04-11', 'day', 'elected', 'sbj.net/stories/sps-board-elects-new-president,84168; sgfcitizen.org/schools/k12-education/with-only-incumbents-filing-no-april-election-needed-for-sps-board-of-education/'),
  ('242bff39-d59c-42de-99b4-bb19db71b508', '9f37819e-ed2a-4698-af04-8574e0f858c1', '523bdbf7-ae99-4f18-ab96-af7900a7c06f', 'Sarah Hough', NULL, 'unknown', NULL, '2025-04-15', 'day', 'elected', 'sgfcitizen.org/schools/k12-education/springfield-school-board-picks-new-president-welcomes-new-members/; sbj.net/stories/sps-board-elects-new-leaders,99338'),
  ('604a1664-ec06-41c3-8c1a-26f5982f32c1', 'cd65d355-e307-4ac7-a8b1-5b1638752c89', 'aabf43b0-d25c-4dd8-935a-379fda2e49a7', 'Rusty MacLachlan', NULL, 'unknown', NULL, '2021-01-01', 'day', 'elected', 'greenecountymo.gov/about/bio.php?id=415; revisor.mo.gov/main/OneSection.aspx?section=49.020'),
  ('0472a26b-dc6b-45cb-9b4a-1b83ecbd0702', '91af1754-d48e-43bc-a4b5-022cf022302c', 'd801f581-4325-4d3f-91af-00bd2238c2a5', 'John C. Russell', NULL, 'unknown', NULL, '2019-01-08', 'day', 'appointed', 'greenecountymo.gov/files/file.php?id=33407; greenecountymo.gov/about/bio.php?id=416'),
  ('879e32b0-95ee-442c-b395-ce3d78a5d4b2', '810d225e-dd05-4763-ba02-9522e4d496e3', 'c0c79a38-18cb-47b6-b90b-b0c6033952f1', 'Bob Dixon', NULL, 'unknown', NULL, '2019-01-01', 'day', 'elected', 'greenecountymo.gov/about/bio.php?id=414; revisor.mo.gov/main/OneSection.aspx?section=49.020'),
  ('776d0f4f-5527-4360-b5b1-743589124e3a', '9f2e8424-b23f-47f3-ad1f-e6c399b94982', '0d36a6d4-ec5a-47dc-b0cf-f9dc206a2462', 'Brent Johnson', NULL, 'unknown', NULL, '2021-09-01', 'day', 'elected', 'greenecountymo.gov/files/file.php?id=40037; revisor.mo.gov/main/OneSection.aspx?section=53.010'),
  ('c0bb2de8-5a9a-4efc-862c-b51b8766cb06', '3ad60dd1-61ec-451a-b2bf-f8c106e20b68', 'fa9ef1b7-1eaa-4833-b32b-b854b077f3ec', 'Cindy Stein', NULL, 'unknown', NULL, '1995-01-02', 'day', 'elected', 'greenecountymo.gov/files/file.php?id=30445; revisor.mo.gov/main/OneSection.aspx?section=55.050'),
  ('62eda212-7768-4942-88a0-1cf58788b11e', '3b7931e9-213c-428b-abe3-fb8748abcaad', '55accb96-158c-45b9-9903-4f68cfc2ffa3', 'Bryan Feemster', NULL, 'unknown', NULL, '2023-01-01', 'day', 'elected', 'greenecounty31.squarespace.com/bryan-feemster; sbj.net/stories/greene-county-circuit-clerk-running-for-state-house-seat,78062'),
  ('f9b15e93-6224-4c19-998d-26b1393739a0', '88b4f60b-1ea1-4e2b-a6ac-bac1b9c9d03c', '5cc7fbad-d2f6-4949-8cf3-b18a5b4325a4', 'Allen Icet', NULL, 'unknown', NULL, '2021-03-01', 'day', 'appointed', 'greenecountymo.gov/about/bio.php?id=413; ksmu.org/news/2021-03-02/governor-parson-appoints-new-greene-county-collector'),
  ('540139c5-eb22-49b8-96e1-df16ce66ce5e', 'b3d3a1e8-085d-44e3-af25-f143148cc287', '5e9ad818-81c4-4901-9eec-3f35dc29827c', 'Shane Schoeller', NULL, 'unknown', NULL, '2015-01-01', 'day', 'elected', 'greenecountymo.gov/about/bio.php?id=412; revisor.mo.gov/main/OneSection.aspx?section=51.020'),
  ('ff7c4813-d88d-4a7e-ad52-74e5489defa9', '7bd966c3-5fbb-48fd-b303-94bf59950dd4', '669214da-0e0e-4001-82b7-c6c003cf3329', 'Sherri Martin', NULL, 'unknown', NULL, '2021-01-01', 'day', 'elected', 'vote.greenecountymo.gov/wp-content/uploads/2021/12/November-3-2020-Official-Results.pdf; sbj.net/stories/parson-confirms-greene-county-public-administrator,62430'),
  ('bd4b2dc1-8320-42b3-ad13-4c47d9e8143e', '66bfb576-58d5-4409-ad57-d4d0dcb73b16', 'a2851120-3bdf-4e98-8ec4-982272ca3e25', 'Cheryl Dawson-Spaulding', NULL, 'unknown', NULL, '2011-01-01', 'day', 'elected', 'greenecountymo.gov/files/file.php?id=2111; greenecountymo.gov/files/file.php?id=46853'),
  ('2580d8bf-7a28-448b-baec-fd4da66688d8', 'dde576d5-0fdd-4221-9317-fa99788bc306', '0dceeced-b572-4946-a94e-6c5d5b56a051', 'Justin Hill', NULL, 'unknown', NULL, '2013-01-01', 'day', 'elected', 'vote.greenecountymo.gov/wp-content/uploads/2022/10/November-6-2012-Official-Results.pdf; greenecountymo.gov/files/file.php?id=1914'),
  ('5a813223-f86f-4026-944d-18d34af10d26', '0157dc45-31ae-4fc0-855d-0ac56b299fb2', 'f8095c63-bd37-46bd-869c-b6e24b845c11', 'Dan Patterson', NULL, 'unknown', NULL, '2011-01-01', 'day', 'elected', 'greenecountymo.gov/files/file.php?id=2111; greenecountymo.gov/about/bio.php?id=409'),
  ('9597cfc3-5da7-43db-b58e-451a4a3c77ea', 'a5391ba7-fa64-4365-81e9-a13769e7121f', '8eb6888c-3e3d-4b6a-80e1-470c170b94af', 'Jim Arnott', NULL, 'unknown', NULL, '2009-01-01', 'day', 'elected', 'greenecountymo.gov/files/file.php?id=46588; greenecountymo.gov/files/file.php?id=1960'),
  ('c63b351f-7bc4-41a7-89c2-aa7e3100b90e', '6314938a-fa01-4e99-84d2-2bfbbf2be904', '2f37b0fa-3b86-4ac6-8a45-6fc92ff9fd24', 'Sydney Scout', NULL, 'unknown', NULL, '2026-04-28', 'day', 'elected', 'alaskasnewssource.com/2026/04/30/anchorage-election-certified-new-names-sworn/?outputType=amp'),
  ('4af3a66e-246b-491d-b864-8d6249f0ecce', '7feb3d6e-bcbd-4cd7-8875-7b169092735f', 'c9c9922a-0a15-4ace-ab10-4c1bdd8a67a3', 'Daniel Volland', NULL, 'unknown', NULL, '2022-07-12', 'day', 'elected', 'alaskapublic.org/news/2022-07-13/anchorage-assembly-approves-process-for-removal-of-a-mayor; alaskapublic.org/news/2022-06-23/volland-poised-to-win-north-anchorage-assembly-race'),
  ('e46e67c1-d09c-4ba2-8b67-fcc4af03623b', '17b992b7-e4bd-4155-a6a6-7d94f3feeb03', '5fd7809c-9f4b-4825-8b53-1797b0be2045', 'Jared Goecker', NULL, 'unknown', NULL, '2025-04-22', 'day', 'elected', 'adn.com/alaska-news/anchorage/2025/04/23/anchorage-assembly-picks-brawley-as-new-vice-chair-keeps-constant-as-chair-and-swears-in-; alaskasnewssource.com/2025/04/23/final-election-results-incumbents-re-elected-anchorage-assembly/?outputType=amp'),
  ('02363a70-b1c6-4219-bb16-cd2c687bfb50', '8afc98f0-19a8-4d25-98dc-78f57dfe6f70', '98f18629-724a-4916-a7f3-e9473f49ab89', 'Donald Handeland', NULL, 'unknown', NULL, '2026-04-28', 'day', 'elected', 'alaskasnewssource.com/2026/04/30/anchorage-election-certified-new-names-sworn/?outputType=amp'),
  ('915ac6d5-a754-41fa-b68e-e59d8e49491a', 'b7e19205-2751-48fc-b16b-221e2cce3512', 'bb8997e5-08ba-42df-b6be-a25d190b3604', 'Kameron Perez-Verdia', NULL, 'unknown', NULL, '2019-04-16', 'day', 'elected', 'adn.com/alaska-news/anchorage/2019/04/17/the-anchorage-election-is-certified-here-are-the-final-results; alaskasnewssource.com/2025/04/23/final-election-results-incumbents-re-elected-anchorage-assembly/?outputType=amp'),
  ('34bf9f47-6db4-4d98-a1f9-10e394fd4bfb', '85455ae1-4b99-438a-a186-c6f686cfff51', '9cf08964-80c3-4200-979a-82bc0c254ecf', 'Anna Brawley', NULL, 'unknown', NULL, '2023-04-25', 'day', 'elected', 'adn.com/alaska-news/anchorage/2023/04/26/christopher-constant-voted-chair-of-anchorage-assembly-after-new-members-sworn-in; alaskapublic.org/news/anchorage/2026-04-10/park-leads-donley-by-22-votes-in-bid-for-midtown-assembly-race-as-more-ballots-are-coun'),
  ('6a1e5116-c430-4148-92e4-3bc2dc96f094', '7ce94fb0-0695-4d97-bf30-bd3a85a3f2db', 'fe50da36-165f-4c44-84c9-8ef490aab274', 'Erin Baldwin Day', NULL, 'unknown', NULL, '2025-04-22', 'day', 'elected', 'adn.com/alaska-news/anchorage/2025/04/23/anchorage-assembly-picks-brawley-as-new-vice-chair-keeps-constant-as-chair-and-swears-in-; alaskasnewssource.com/2025/04/23/final-election-results-incumbents-re-elected-anchorage-assembly/?outputType=amp'),
  ('bc71dc47-7adb-49d4-88e8-d2aa4509ac5e', '72d0a2a4-ea42-492e-9776-8604d5ba3e1d', '3575f58e-663f-4aa5-bd0c-d851ba508ab7', 'Janice Park', NULL, 'unknown', NULL, '2026-04-28', 'day', 'elected', 'alaskasnewssource.com/2026/04/30/anchorage-election-certified-new-names-sworn/?outputType=amp'),
  ('7e5aec63-1cff-473d-8193-49bd5937a6e5', '0e9bc74e-8f75-4e8e-8896-0bb8e9d99dea', '007aff18-3e6c-4660-bfc9-79edb087b547', 'Yarrow Silvers', NULL, 'unknown', NULL, '2025-04-22', 'day', 'elected', 'adn.com/alaska-news/anchorage/2025/04/23/anchorage-assembly-picks-brawley-as-new-vice-chair-keeps-constant-as-chair-and-swears-in-; alaskasnewssource.com/2025/04/23/final-election-results-incumbents-re-elected-anchorage-assembly/?outputType=amp'),
  ('f7b71d0e-d61b-4e8e-bde6-9396fbce3f97', '4ad41ce9-6e66-4073-8309-742e5a4a740c', '6afbd18d-76a0-4ce4-9c34-c92da8e0b2c3', 'George Martinez', NULL, 'unknown', NULL, '2023-04-25', 'day', 'elected', 'adn.com/alaska-news/anchorage/2023/04/26/christopher-constant-voted-chair-of-anchorage-assembly-after-new-members-sworn-in; alaskapublic.org/news/anchorage/2026-04-10/park-leads-donley-by-22-votes-in-bid-for-midtown-assembly-race-as-more-ballots-are-coun'),
  ('17fc2b42-23fa-4cf0-8136-0cced0fd0227', '7b4ad753-60c5-4cfe-b6f2-2a9cc8580806', '609004ef-cc60-4f9f-8edc-53ce861e67f0', 'Keith McCormick', NULL, 'unknown', NULL, '2025-04-22', 'day', 'elected', 'adn.com/alaska-news/anchorage/2025/04/23/anchorage-assembly-picks-brawley-as-new-vice-chair-keeps-constant-as-chair-and-swears-in-; alaskasnewssource.com/2025/04/23/final-election-results-incumbents-re-elected-anchorage-assembly/?outputType=amp'),
  ('7c2b8929-47e3-4e00-a0e2-f955c6e79c73', '4721078e-8ff9-448d-a4ab-86807ba1cc43', 'f1781e4d-3b68-4fd6-ac29-44f145ac8460', 'Margo Bellamy', NULL, 'unknown', NULL, '2019-05-01', 'month', 'elected', 'adn.com/alaska-news/anchorage/2019/04/03/bellamy-marsett-lead-in-anchorage-school-board-races-that-attracted-big-advertising-spend; adn.com/alaska-news/anchorage/2022/03/16/anchorage-school-board-candidate-qa-margo-bellamy'),
  ('f99b33cb-28ee-47d5-a71f-4ff5b7110476', '7362c263-e21a-48a3-a3d2-4223a12c4fcd', 'a29bb750-48e4-4f62-bb15-e05985882976', 'Kelly Lessens', NULL, 'unknown', NULL, '2021-05-03', 'day', 'elected', 'alaskasnewssource.com/2021/05/04/candidates-in-two-anchorage-school-board-races-maintain-their-leads-after-recounts/?outputType=am; thebluealaskan.com/this-week-in-sanity-may-8-2021/'),
  ('83aa2de6-9c7d-472a-a0a3-fc059b528aaa', '11583aaf-7287-4e6b-8eb4-9ff30a53325f', 'c1e54154-d377-4c11-83b2-3361be8f2654', 'Rachel Blakeslee', NULL, 'unknown', NULL, '2026-05-01', 'month', 'elected', 'mustreadalaska.com/anchorage-general-election-school-board-seats-go-to-left-wing-candidates; adn.com/alaska-news/education/2026/03/09/anchorage-school-board-race-features-wide-gaps-in-experience-visions-for-the-district/'),
  ('ba7e9c71-6d2d-467d-ae86-ee72b997b860', 'dc700890-2599-4d64-a993-a427476b6337', '2e872a3a-f063-4725-8640-cf940d4ad463', 'Paul McDonogh', NULL, 'unknown', NULL, '2026-05-01', 'month', 'elected', 'alaskapublic.org/news/education/2026-11-20/anchorage-school-board-member-mcdonogh-resigns; alaskapublic.org/news/education/2026-12-17/lori-rucksdashel-sworn-in-as-interim-anchorage-school-board-member'),
  ('d186662d-a803-44a9-87c4-72052b086906', '104474dd-7605-4564-ac88-39913d4ed02e', 'd48323b4-da01-41ed-9546-1861f8b96019', 'Pat Higgins', NULL, 'unknown', NULL, '2021-05-03', 'day', 'elected', 'alaskasnewssource.com/2021/05/04/candidates-in-two-anchorage-school-board-races-maintain-their-leads-after-recounts/?outputType=am; thebluealaskan.com/this-week-in-sanity-may-8-2021/'),
  ('2c697929-5a4d-42e5-86d1-134b54c2a7ca', 'e4e7452e-316c-4b24-8b53-460e89b4cb66', '42c84b0b-46c6-4fef-9547-963929f4d6b3', 'Dora Wilson', NULL, 'unknown', NULL, '2021-05-03', 'day', 'elected', 'thebluealaskan.com/this-week-in-sanity-may-8-2021/; alaskapublic.org/news/2021-04-21/anchorage-assembly-certifies-municipal-election'),
  ('f0553d02-95b1-4fb7-bd6d-ab1186ca6f21', 'cf522f34-c924-41a5-aeec-a1e440d8dbaf', 'eaafa0db-620e-4961-b3e2-6e71de3b6a50', 'Carl Jacobs', NULL, 'unknown', NULL, '2021-05-03', 'day', 'elected', 'thebluealaskan.com/this-week-in-sanity-may-8-2021/; alaskapublic.org/news/2021-04-21/anchorage-assembly-certifies-municipal-election'),
  ('23dcb104-9d12-5fdc-bc96-ccd5152fd796', '34b4e239-05c7-56a5-9570-481b41e5ea1c', '3abc27f4-86ce-42a9-8abf-e13610961f49', 'Andrew S. Gleason', NULL, 'unknown', NULL, '2023-01-01', 'day', 'elected', 'msa.maryland.gov/msa/mdmanual/36loc/so/elect/general/so2022.html; 2021mdmanual.msa.maryland.gov/msa/mdmanual/36loc/so/html/soe.html'),
  ('7ee6e91c-8e4a-5c39-aca9-8722ab698a8e', '78c8d3df-cc06-577b-97bc-d344e269fffd', '84ba2ca0-66cd-4bbb-8bc3-ec8793301cb7', 'Mary Beth Bozman', NULL, 'unknown', NULL, '2025-01-01', 'day', 'elected', 'msa.maryland.gov/msa/mdmanual/36loc/so/elect/general/so2024.html; 2024mdmanual.msa.maryland.gov/msa/mdmanual/36loc/so/html/soe.html'),
  ('e8288a05-fd96-5988-a375-3e3929712942', '5af7293a-6320-5c38-beb5-3f62adc05a5b', '47479f00-a110-496a-b157-d79481624c07', 'William J. McInturff, Jr.', NULL, 'unknown', NULL, '2021-04-20', 'day', 'appointed', '2022mdmanual.msa.maryland.gov/msa/mdmanual/36loc/so/html/soe.html; files-backend.assets.thrillshare.com/documents/asset/uploaded_file/3497/Scps/8d7cf913-e448-46b3-8a7a-71b89205938a/Public-Board-Age'),
  ('c6c6fead-693d-4fde-853d-40068e81e601', 'b044452b-8a0e-4dee-8074-1210b1285ef5', '77a2da61-ddb5-4c76-be54-74ecda8c188b', 'Eric Colvin', NULL, 'unknown', NULL, '2018-12-03', 'day', 'elected', '2025mdmanual.msa.maryland.gov/msa/mdmanual/36loc/sm/leg/html/msa17983.html; thebaynet.com/?p=788125'),
  ('8d09302f-066a-454a-b959-7bca253ff525', '73c68742-794a-4e95-ad38-a946be0d8735', '353ad5ef-a345-4329-83f7-f3ea2605e5fb', 'Michael L. Hewitt', NULL, 'unknown', NULL, '2014-12-01', 'day', 'elected', '2025mdmanual.msa.maryland.gov/msa/mdmanual/36loc/sm/leg/html/msa17018.html; thebaynet.com/it-was-a-changing-of-the-guard-in-st-marys-html/'),
  ('2ff01bf7-adff-473d-95df-688d02a7002f', '5cc5428a-b730-4ef5-b321-3cd0f3c52d17', '01557f67-8955-4e32-9139-a802ebea1230', 'Mike Alderson, Jr.', NULL, 'unknown', NULL, '2022-12-05', 'day', 'elected', '2025mdmanual.msa.maryland.gov/msa/mdmanual/36loc/sm/leg/html/msa18459.html; smnewsnet.com/?p=512454'),
  ('5c6c7369-803a-4c8f-b901-82f78157e91e', '98bd2860-24b5-48e1-9dff-1606a0fe2a56', 'ce6bd676-2971-47ac-ab90-d0441455dae9', 'Scott R. Ostrow', NULL, 'unknown', NULL, '2022-12-05', 'day', 'elected', '2025mdmanual.msa.maryland.gov/msa/mdmanual/36loc/sm/leg/html/msa18460.html; elections.maryland.gov/elections/2026/general_results/gen_results_2026_by_county_19.html'),
  ('0bb67a9e-c674-456c-b16b-e14212913e30', '608317e3-1436-4ee0-8c2d-fb675e33a9fa', 'ed276c29-920c-491e-9b44-d6663327a17e', 'James R. Guy', NULL, 'unknown', NULL, '2014-12-01', 'day', 'elected', '2025mdmanual.msa.maryland.gov/msa/mdmanual/36loc/sm/leg/html/msa17016.html; thebaynet.com/it-was-a-changing-of-the-guard-in-st-marys-html/'),
  ('d3cc9167-b1e3-4cea-87b0-8fd1d08cb054', '469e0778-4bf5-4857-84bf-40112f0bb12a', '141a20d3-e806-4242-b637-92897e0bd643', 'Heather M. Earhart', NULL, 'unknown', NULL, '2022-10-11', 'day', 'appointed', '2024mdmanual.msa.maryland.gov/msa/mdmanual/37mun/leonard/html/l.html; southernmarylandchronicle.com/2026/05/06/leonardtown-town-council-election-results-2026-three-incumbents-return-for-new-terms/'),
  ('78fa7f0b-1b8b-4ab5-8682-c34833dd2bc1', '56293210-08d5-4c0a-995d-825f72f28c7c', '6100d76d-4d8c-425a-a657-04ff619a46e2', 'Mary Maday Slade', NULL, 'unknown', NULL, '2018-05-14', 'day', 'elected', 'files.brokercheck.finra.org/individual/individual_3265493.pdf; informedstmarys.com/news/town-council-elections'),
  ('8b680735-c22f-4c66-92c4-210ee03a640d', '7b448bfb-6c57-4674-a9d2-0b8a2fa11804', 'af99dc38-487c-4597-ae33-28d519e9ae2a', 'Nick B. Colvin', NULL, 'unknown', NULL, '2020-05-01', 'month', 'elected', 'informedstmarys.com/news/leonardtown-election-forum; 2020mdmanual.msa.maryland.gov/msa/mdmanual/37mun/leonard/html/l.html'),
  ('91bd45bc-4613-4566-ad72-b5dd363335fb', '27de208e-77ca-4205-bd6c-c486279735da', '3e9ddb33-d75c-4b5f-b477-4e4a7a1d5d20', 'J. Maguire Mattingly IV', NULL, 'unknown', NULL, '2012-05-14', 'day', 'elected', 'scribd.com/document/92296396/2012-05-03-The-County-Times; 2012mdmanual.msa.maryland.gov/msa/mdmanual/37mun/leonard/html/l.html'),
  ('f6c578e1-fa94-44b2-94b3-f277f2775cb6', 'f3097aa4-833e-48b5-8aa2-7ee0a7f13078', '7031bed0-6db5-4706-b344-6786e6e10218', 'Christy Hollander', NULL, 'unknown', NULL, '2018-05-14', 'day', 'elected', '2018mdmanual.msa.maryland.gov/msa/mdmanual/37mun/leonard/html/l.html; informedstmarys.com/news/town-council-elections'),
  ('88d20ac5-c5c4-4155-af34-9009412b03a1', '6eeea63e-ce0d-4b66-a543-e4059f92b845', '36d9868b-55c8-436a-a4b1-aeace92886f4', 'Daniel W. Burris', NULL, 'unknown', NULL, '2012-05-14', 'day', 'elected', 'scribd.com/document/92296396/2012-05-03-The-County-Times; msa.maryland.gov/msa/mdmanual/37mun/leonard/html/lmayors.html'),
  ('ee47aaff-18df-4c1f-b437-9346c28c2755', '9d15a1cf-5b3e-482e-a650-b51170528dc1', 'a6308f08-fb55-479e-ab35-72a2a0dffc59', 'Rod Beck', NULL, 'unknown', NULL, '2021-01-11', 'day', 'elected', 'adacounty.id.gov/elections/wp-content/uploads/sites/38/01-Ada-County-Results-Election-Night-November-2020-Official.pdf; canvass.sos.idaho.gov/candidates/view/15048'),
  ('75ad1ea2-61bc-481a-b3ee-fc90f80641d9', '3d3eac96-2160-4afc-8c12-826351cc7b4f', '8c613253-f415-4794-b0bc-6b75bdc14cef', 'Duane Sutton', NULL, 'unknown', NULL, '2009-01-06', 'day', 'elected', 'sdsos.gov/elections-voting/election-resources/election-history/2008/2008_general_election_county_races__ballot_questions.aspx; hubcityradio.com/commissioner-duane-sutton-talks-about-his-re-election-campaign/'),
  ('459f437f-7e24-45d1-b44a-d2f4d9946ddf', 'e185965b-a3dd-4742-8013-ae72e857f32f', '1d39136c-e29b-4232-b7a3-37ae64a73c1d', 'Todd Blanche', NULL, 'unknown', NULL, '2026-08-10', 'day', 'appointed', 'justice.gov/ag/staff-profile/meet-attorney-general'),
  ('1ef6ebee-bd59-4ed4-86c0-7b43b676ef34', '6fccd939-1a0f-4aca-8114-bcc28ef7f8bb', '33c99a89-c766-4995-95bf-ccba7f3320b0', 'Markwayne Mullin', NULL, 'unknown', NULL, '2026-03-24', 'day', 'appointed', 'dhs.gov/secretary'),
  ('06d7d298-5c01-4e01-9cf6-479e2a860317', '237ac7cd-7835-4fb4-a69a-cd6524e40fdc', 'b6a13df7-5cff-429a-89c0-f16351b7b638', 'Keith E. Sonderling', NULL, 'unknown', NULL, '2026-10-02', 'day', 'appointed', 'dol.gov/agencies/osec'),
  ('7f423afd-6a6b-4741-8eeb-cff9577b006f', '0d97085c-eca6-4530-9fc7-512ca05487b9', '12866507-3745-4640-aa27-2043c4ec91f2', 'Bill Keating', NULL, 'unknown', '2027-01-02', '2011-01-05', 'day', 'elected', 'unitedstates.github.io/congress-legislators/legislators-current.json'),
  ('848404b6-3d2d-4e84-a8f3-27acffabef3f', '5bd54ac0-c8b9-486c-844c-ecc4313e5de7', 'e0bac3a9-0ae5-412d-89df-cfd5aa820754', 'Nanette Diaz Barragán', NULL, 'unknown', '2027-01-02', '2017-01-03', 'day', 'elected', 'unitedstates.github.io/congress-legislators/legislators-current.json'),
  ('ae9b2b49-e367-4326-9604-66aca2f9899c', 'c06165d2-008c-4fe3-93cd-e31fbd6e377f', '85c037a6-ad79-434c-9890-4e32ca99a812', 'Lou Correa', NULL, 'unknown', '2027-01-02', '2017-01-03', 'day', 'elected', 'unitedstates.github.io/congress-legislators/legislators-current.json'),
  ('7cbde531-74bb-4e52-a850-7376669ecdc3', '18a77e35-5a28-49aa-b2aa-c6cd16ef2683', 'a6520549-3b88-4f84-b22a-a4b388d85044', 'Sonia Sotomayor', NULL, 'unknown', NULL, '2009-08-08', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('6e4fa61c-c79d-428b-a10c-ffb18b30d456', 'cf9eedf6-6b3a-4392-a208-96c13dee5c31', 'ae0333ae-78dd-4803-a0dd-ce6c992faf37', 'Ketanji Brown Jackson', NULL, 'unknown', NULL, '2022-06-30', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('25a28ba3-429b-421d-bb9b-628add2f4287', '91bf3009-5727-4209-b6a1-92e838ab9d72', 'd6345cce-6b9f-46af-9ec9-092eba6c33db', 'Amy Coney Barrett', NULL, 'unknown', NULL, '2020-10-27', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('55a62d13-024b-4102-baa8-5591a62868af', '271cb982-37fd-4894-9662-440c13ae3b70', 'e72ce14f-50fd-448f-81bb-e23d21c79b93', 'Clarence Thomas', NULL, 'unknown', NULL, '1991-10-23', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('3cbea406-4795-44b8-8bc8-2540b1f23c97', '8d2f904f-9acf-46c5-9740-02e840b6b654', 'b4cb6fb8-e7f4-466b-b923-5a30acb0eb8e', 'Elena Kagan', NULL, 'unknown', NULL, '2010-08-07', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('edd9e8a8-c5b5-41ab-b262-9adaf1a7fde3', '89d3e869-1dce-4209-b2d4-761c8a364a59', '3e32781a-be98-41d3-9fdf-90a030124a30', 'Brett M. Kavanaugh', NULL, 'unknown', NULL, '2018-10-06', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('84b86046-d75d-4758-b74c-e51751ee98e0', 'c7c66fbb-0423-4c6f-86d2-e6e6618ed8fe', '16aa10f4-f939-4827-80cd-645cb83592c7', 'Samuel A. Alito Jr.', NULL, 'unknown', NULL, '2006-01-31', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('14e60783-90d9-4173-8ef5-f99b6568f5a9', 'caea1052-fcad-431b-82c0-9d563f9f5361', 'c6ac2711-8b27-4656-9fbf-98d5dd993859', 'Neil M. Gorsuch', NULL, 'unknown', NULL, '2017-04-10', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('59d817e3-1c9e-47dd-813e-031a54e4e879', '5451de63-168f-4d86-b4b9-4e334fc39c9d', '9e63c4ab-8510-490a-8089-49113fe7931b', 'John G. Roberts Jr.', NULL, 'unknown', NULL, '2005-09-29', 'day', 'appointed', 'supremecourt.gov/about/members_text.aspx'),
  ('5a575e11-53bc-4bc6-8e57-8ba7a6912c6a', '5140aae6-5065-43f0-8b5d-533b2651875b', 'f2c63f37-267f-4ff9-8a77-a908af6c6966', 'Jan M. Bennetts', '2014-01-01', 'year', NULL, '2014-11-04', 'day', 'appointed', 'spokesman.com/stories/2014/nov/05/ada-county-gets-first-new-county-prosecutor-40-yea/'),
  ('cec06d37-bdf0-4bd7-8e80-ad72e3feea24', 'fdfdd3b3-7815-468b-b168-ea1dbc7cf2e1', '5887ac70-3c33-4488-b0ce-4ebe4c605827', 'Elizabeth Mahn', '2019-01-01', 'year', NULL, '2019-01-14', 'day', 'elected', 'idcounties.org/wp-content/uploads/2019/11/2018-General-Election-Results.pdf; ksl.com/article/46367181');

-- old_name NULL: a seat nobody has held yet. future: takes office in January 2027. known: the person is already in our data.
CREATE TEMP TABLE ca_0859_turn (office_id uuid, title text, old_name text, new_pid uuid, new_name text, first_name text, last_name text,
  start_date date, prec text, future boolean, known boolean, how text, src text, ended text) ON COMMIT DROP;
INSERT INTO ca_0859_turn VALUES
  ('9597cfc3-5da7-43db-b58e-451a4a3c77ea', 'Sheriff', 'Jim Arnott', '4cf2ef48-c9c6-5e31-81df-978ee0749350', 'Jason Johnson', 'Jason', 'Johnson', '2026-08-18', 'day', false, false, 'appointed', 'greenecountymo.gov/files/file.php?id=46588; ky3.com/2026/08/18/greene-county-commission-accepts-sheriff-arnotts-resignation-names-johnson-interim-sheriff/', 'resigned'),
  ('ba7e9c71-6d2d-467d-ae86-ee72b997b860', 'School Board Member, Seat D', 'Paul McDonogh', '06b747b8-f795-5967-b89b-8132dcb540fd', 'Lori Rucksdashel', 'Lori', 'Rucksdashel', '2026-12-17', 'day', false, false, 'appointed', 'alaskapublic.org/news/education/2026-12-17/lori-rucksdashel-sworn-in-as-interim-anchorage-school-board-member', 'resigned'),
  ('0bb67a9e-c674-456c-b16b-e14212913e30', 'President, Board of County Commissioners', 'James R. Guy', 'b97053ef-2e16-53ef-999c-d27f8551615e', 'Roy H. Alvey', 'Roy', 'Alvey', '2026-12-07', 'day', false, false, 'elected', 'stmaryscountymd.gov/csmc/; elections.maryland.gov/elections/2026/general_results/gen_results_2026_by_county_19.html', 'term_expired'),
  ('2ff01bf7-adff-473d-95df-688d02a7002f', 'Commissioner, District 3', 'Mike Alderson, Jr.', 'bc019048-6745-5531-8064-c04e5c3cf8a0', 'John E. O''Connor', 'John', 'O''Connor', '2026-12-07', 'day', false, false, 'elected', 'stmaryscountymd.gov/csmc/; elections.maryland.gov/elections/2026/general_results/gen_results_2026_by_county_19.html', 'term_expired'),
  ('8d09302f-066a-454a-b959-7bca253ff525', 'Commissioner, District 2', 'Michael L. Hewitt', 'f43ac329-1207-5191-8b1e-03961b74e474', 'Tom Phelan', 'Tom', 'Phelan', '2026-12-07', 'day', false, false, 'elected', 'stmaryscountymd.gov/csmc/; elections.maryland.gov/elections/2026/general_results/gen_results_2026_by_county_19.html', 'term_expired'),
  ('23dcb104-9d12-5fdc-bc96-ccd5152fd796', 'School Board Member (District 1)', 'Andrew S. Gleason', '9f7d8897-9cd9-5565-9917-90438e1a6bd9', 'Valentina Downing', 'Valentina', 'Downing', '2027-01-01', 'day', true, false, 'elected', 'elections.maryland.gov/elections/2026/general_results/gen_results_2026_by_county_20.html; mgaleg.maryland.gov/2026RS/chapters_noln/Ch_151_sb0508T.pdf', 'term_expired'),
  ('e8288a05-fd96-5988-a375-3e3929712942', 'School Board Member (District 3)', 'William J. McInturff, Jr.', '59823fe7-c247-53c2-b29c-408e86705b53', 'James White, Jr.', 'James', 'White', '2027-01-01', 'day', true, false, 'elected', 'elections.maryland.gov/elections/2026/general_results/gen_results_2026_by_county_20.html; mgaleg.maryland.gov/2026RS/chapters_noln/Ch_151_sb0508T.pdf', 'term_expired'),
  ('db97e432-1314-57dd-9589-a4db017ae2da', 'School Board Member (District 5)', 'John Atwell Robertson', '75e0f73c-1945-5678-ac89-97b2d3c24b84', 'Ron Purnell', 'Ron', 'Purnell', '2027-01-01', 'day', true, false, 'elected', 'elections.maryland.gov/elections/2026/general_results/gen_results_2026_by_county_20.html; mgaleg.maryland.gov/2026RS/chapters_noln/Ch_151_sb0508T.pdf', 'term_expired'),
  ('64ed4973-b645-4a56-bdc0-b050946a231d', 'Commissioner, District 1', 'Ryan Davidson', '17a1d94c-788a-5118-88c6-283a54f4e8d5', 'Kelceymarie Warner', 'Kelceymarie', 'Warner', '2027-01-11', 'day', true, false, 'elected', 'adacounty.id.gov/elections/wp-content/uploads/sites/38/01-Ada-County-Results-Election-Night-November-2026-OFFICIAL.pdf; legislature.idaho.gov/statutesrules/idstat/Title59/T59CH4/SECT59-404/', 'term_expired'),
  ('cec06d37-bdf0-4bd7-8e80-ad72e3feea24', 'Treasurer', 'Elizabeth Mahn', 'e5042d0a-8b4e-5477-bf93-f1b50101dc8c', 'Todd Christensen', 'Todd', 'Christensen', '2027-01-11', 'day', true, false, 'elected', 'adacounty.id.gov/elections/wp-content/uploads/sites/38/01-Ada-County-Results-Election-Night-November-2026-OFFICIAL.pdf; legislature.idaho.gov/statutesrules/idstat/Title59/T59CH4/SECT59-404/', 'term_expired'),
  ('d97f5564-5415-4ae2-b137-a9dc77f68311', 'Coroner', 'Richard D. Riffle', 'dd88e3ff-5b96-5df2-8ac5-94fb426d6cc3', 'Dotti Owens', 'Dotti', 'Owens', '2027-01-11', 'day', true, false, 'elected', 'adacounty.id.gov/elections/wp-content/uploads/sites/38/01-Ada-County-Results-Election-Night-November-2026-OFFICIAL.pdf; idcounties.org/wp-content/uploads/2019/11/2018-General-Election-Results.pdf', 'term_expired'),
  ('9e84f4ac-017d-49a9-9705-fe2672e393a1', 'Sheriff', 'Dave Lunzman', 'd558e7a6-1159-562b-b86a-42b355d8b519', 'Robert L. Weinmeister', 'Robert', 'Weinmeister', '2027-01-04', 'day', true, false, 'elected', 'aberdeeninsider.com/brown-county-11-6-26-election-canvass-minutes/; sdlegislature.gov/api/Statutes/7-7-1.html', 'term_expired'),
  ('254f511e-64de-4838-8713-6181bce1517b', 'Council Member, District 3', 'Tom Eblen', '468087f5-20f3-57d6-badf-caac9ad1c927', 'Griffin VanMeter', 'Griffin', 'VanMeter', '2027-01-04', 'day', true, false, 'elected', 'weku.org/lexington-richmond/2026-11-04/four-lexington-council-district-seats-turnover-in-tuesdays-election-who-won-each-race; smileypete.com/community/civic-connections-welcoming-a-new-urban-county-council/', 'term_expired'),
  ('6f2a1c32-337d-49b2-a207-583f5aa64824', 'Council Member, District 4', 'Emma Curtis', '95adbd84-a54d-5c71-9f65-a0294f25730e', 'Brenda Monarrez', 'Brenda', 'Monarrez', '2027-01-04', 'day', true, false, 'elected', 'weku.org/lexington-richmond/2026-11-04/four-lexington-council-district-seats-turnover-in-tuesdays-election-who-won-each-race; smileypete.com/community/civic-connections-welcoming-a-new-urban-county-council/', 'term_expired'),
  ('8f7f3c8d-f275-412b-a476-a25ec92b2777', 'Council Member, District 5', 'Liz Sheehan', '10f19df4-8609-598d-afd5-59156543ed4c', 'Stephenie Hoelscher', 'Stephenie', 'Hoelscher', '2027-01-04', 'day', true, false, 'elected', 'news.civiclex.org/lexingtons-2026-election-results-see-who-won-mayor-council-school-board-and-more/; smileypete.com/community/civic-connections-welcoming-a-new-urban-county-council/', 'term_expired'),
  ('54c6d135-67bd-442b-aec7-8e2576cf63e6', 'Council Member, District 6', 'Lisa Higgins-Hord', '33517565-44a3-5dd6-b991-55620505ead1', 'Tina Bryson', 'Tina', 'Bryson', '2027-01-04', 'day', true, false, 'elected', 'wkyt.com/2026/11/04/lexington-voters-elect-council-members-pass-charter-amendments/; smileypete.com/community/civic-connections-welcoming-a-new-urban-county-council/', 'term_expired'),
  ('c5690359-561f-418c-af07-80ebf1fd96fb', 'Council Member, District 10', 'Dave Sevigny', '76d506ab-f481-5eb3-91bc-b501196865f2', 'Chris Woodall', 'Chris', 'Woodall', '2027-01-04', 'day', true, false, 'elected', 'news.civiclex.org/lexingtons-2026-election-results-see-who-won-mayor-council-school-board-and-more/; smileypete.com/community/civic-connections-welcoming-a-new-urban-county-council/', 'term_expired'),
  ('81c46485-d22a-44b1-9b0c-42a2d8bacfcc', 'Council Member, District 11', 'Jennifer Reynolds', '6e7639c2-4c7e-5119-a0d0-047dac881764', 'Cassandra Vogl', 'Cassandra', 'Vogl', '2027-01-04', 'day', true, false, 'elected', 'weku.org/lexington-richmond/2026-11-04/four-lexington-council-district-seats-turnover-in-tuesdays-election-who-won-each-race; smileypete.com/community/civic-connections-welcoming-a-new-urban-county-council/', 'term_expired'),
  ('8848adab-8272-4979-a4a1-f59f6ab07ccb', 'Constable, District 1', 'Andrea Welker', '0401da2b-e24b-5d1b-a360-92c131d2259f', 'Robert Miller', 'Robert', 'Miller', '2027-01-04', 'day', true, false, 'elected', 'lex.vote/constable; fayettedemocrats.org/2026-action/', 'term_expired'),
  ('857a797b-e792-4b10-9859-0ef03f33a19d', 'Magistrate, District 2', 'Lisa Moore Fath', '2124f773-3cfa-5048-bc30-fd16a65bf886', 'Karen Summers', 'Karen', 'Summers', '2027-01-04', 'day', true, false, 'elected', 'lex.vote/magistrate; fayettedemocrats.org/2026-action/', 'term_expired'),
  ('4b606003-d571-4fc0-8ccd-c085160d8107', 'Fiscal Court Commissioner, District 1', 'Brian Miller', '989ac9a9-d099-544a-8ab8-12f2ae4303b2', 'Perry Scott Gibson', 'Perry', 'Gibson', '2027-01-04', 'day', true, false, 'elected', 'lex.vote/county-commissioner; fayettedemocrats.org/2026-action/', 'term_expired'),
  ('501b5690-e2b2-4416-a2ca-117dfe2ff7c1', 'Fiscal Court Commissioner, District 2', 'Alayne White', '6e80de26-378d-55cc-b2e2-91a75ed25611', 'Elizabeth Ann Hatfield', 'Elizabeth', 'Hatfield', '2027-01-04', 'day', true, false, 'elected', 'lex.vote/county-commissioner; fayettedemocrats.org/2026-action/', 'term_expired'),
  ('f2692b8f-86ce-4e76-8a84-1f78c5b47ea0', 'Fiscal Court Commissioner, District 3', 'David Lowe', '7c6f7583-c081-572f-9f53-74c37f98f9bb', 'Chance M. E. McNamara', 'Chance', 'McNamara', '2027-01-04', 'day', true, false, 'elected', 'lex.vote/county-commissioner; fayettedemocrats.org/2026-action/', 'term_expired'),
  ('ae36db89-a805-4a49-9095-97361d74a29f', 'Council Member, At-Large', 'Chuck Ellinger II', 'cbb202de-4896-5394-a0b2-f845b05ca08e', 'Stephanie Spires', 'Stephanie', 'Spires', '2027-01-04', 'day', true, false, 'elected', 'news.civiclex.org/lexingtons-2026-election-results-see-who-won-mayor-council-school-board-and-more/; smileypete.com/community/civic-connections-welcoming-a-new-urban-county-council/', 'term_expired');

CREATE TEMP TABLE ca_0859_early (office_id uuid, politician_id uuid, full_name text, term_id uuid, stored_start date, first_start date, prec text, how text, src text) ON COMMIT DROP;
INSERT INTO ca_0859_early VALUES
  ('adefde15-ca10-4132-8a2e-4bd0c65fe8c5', '405cab87-be59-4bf9-abf9-a98ecb6fec44', 'Rosalind A. Bryant', '0b2ba7a9-6a54-43b8-b07d-db7aed64e5ab', '2023-01-01', '2020-01-01', 'year', 'appointed', 'lex.vote/magistrate'),
  ('857a797b-e792-4b10-9859-0ef03f33a19d', '5171d9ae-da6d-4193-a3ad-4bdad1eefebe', 'Lisa Moore Fath', 'a6693db6-a2d2-4297-8088-f49f7d590888', '2023-01-01', '2019-01-07', 'day', 'elected', 'lex.vote/magistrate; apps.legislature.ky.gov/Law/Constitution/Constitution/ViewConstitution?rsn=108');

CREATE TEMP TABLE ca_0859_merge (full_name text, old_office uuid, new_office uuid, term_id uuid) ON COMMIT DROP;
INSERT INTO ca_0859_merge VALUES
  ('Todd Blanche', '459f437f-7e24-45d1-b44a-d2f4d9946ddf', '26ebd35a-6176-47f1-a924-bd88e85307dd', '1d39136c-e29b-4232-b7a3-37ae64a73c1d'),
  ('Markwayne Mullin', '1ef6ebee-bd59-4ed4-86c0-7b43b676ef34', 'f3d8e3af-086b-4901-8ac6-12fe9f9fcc28', '33c99a89-c766-4995-95bf-ccba7f3320b0');

CREATE TEMP TABLE ca_0859_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0859_starts UNION SELECT new_pid FROM ca_0859_turn UNION SELECT politician_id FROM ca_0859_early;

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0859_starts pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 80 THEN RAISE EXCEPTION 'CA_0859 P1: % of 80 terms are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.offices o ON o.id = pl.office_id AND o.title = pl.title;
  IF n <> 24 THEN RAISE EXCEPTION 'CA_0859 P1: % of 24 seats have the planned title', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id JOIN essentials.politicians p ON p.id = och.politician_id AND p.full_name = pl.old_name;
  IF n <> 24 THEN RAISE EXCEPTION 'CA_0859 P1: % of 24 changing seats have the planned holder', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.offices o ON o.id = pl.office_id AND o.is_vacant LEFT JOIN essentials.office_terms t ON t.office_id = o.id WHERE pl.old_name IS NULL AND t.id IS NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0859 P1: % of 0 empty seats are flagged and have no term', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid AND p.full_name = pl.new_name WHERE pl.known;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0859 P1: % of 0 known people are found', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.politicians p ON p.id = pl.new_pid OR lower(p.full_name) = lower(pl.new_name) WHERE NOT pl.known AND NOT (pl.new_name = ANY (ARRAY['James White, Jr.', 'Robert Miller']::text[]) AND p.id <> pl.new_pid);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0859 P1: % of the newcomers are already here', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_early e JOIN essentials.office_terms t ON t.id = e.term_id AND t.office_id = e.office_id AND t.politician_id = e.politician_id AND t.term_start = e.stored_start
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms x WHERE x.office_id = e.office_id AND x.id <> t.id AND (x.term_start IS NULL OR x.term_start < e.stored_start));
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0859 P1: % of 2 stored rows have nothing in front of them', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_merge g JOIN essentials.offices a ON a.id = g.old_office JOIN essentials.offices z ON z.id = g.new_office AND z.district_id = a.district_id AND z.chamber_id = a.chamber_id
    JOIN essentials.office_terms t ON t.id = g.term_id AND t.office_id = a.id
   WHERE (SELECT count(*) FROM essentials.office_terms x WHERE x.office_id = a.id) = 1 AND NOT EXISTS (SELECT 1 FROM essentials.races r WHERE r.office_id = a.id)
     AND NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.office_id = a.id) AND NOT EXISTS (SELECT 1 FROM essentials.office_designations d WHERE d.office_id = a.id)
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.office_id = z.id AND h.politician_id IS NOT NULL);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0859 P1: % of 2 doubled cabinet offices are as planned', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0859)' FROM ca_0859_turn WHERE NOT known AND new_name <> ALL (ARRAY['James White, Jr.', 'Robert Miller']::text[]);
-- same name, different person: see @duplicate-pair above
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0859)' FROM ca_0859_turn WHERE NOT known AND new_name = ANY (ARRAY['James White, Jr.', 'Robert Miller']::text[]);
SET LOCAL essentials.allow_duplicate_name = 'off';

-- @incumbency-decision: gated — dates starts and changes 24 seats; the guard compares every race row of all these people, after the corrections below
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0859_people);

UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0859: start was ' || coalesce(pl.old_start::text, 'NULL') || '; ' || pl.evidence
  FROM ca_0859_starts pl WHERE t.id = pl.term_id;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, source)
SELECT office_id, politician_id, first_start, stored_start - 1, prec, how, 'CA_0859: earlier unbroken service, ' || src FROM ca_0859_early;

UPDATE essentials.office_terms t SET office_id = g.new_office FROM ca_0859_merge g WHERE t.id = g.term_id;
DELETE FROM essentials.offices o USING ca_0859_merge g WHERE o.id = g.old_office AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id);
UPDATE essentials.offices SET vacant_since = NULL WHERE id = 'f3d8e3af-086b-4901-8ac6-12fe9f9fcc28';

UPDATE essentials.office_terms t SET source = t.source || ' | CA_0859: succeeded by ' || pl.new_name || ', ' || pl.src
  FROM ca_0859_turn pl JOIN essentials.politicians p ON p.full_name = pl.old_name
 WHERE t.office_id = pl.office_id AND t.politician_id = p.id AND p.id <> pl.new_pid
   AND (NOT pl.future OR NOT EXISTS (SELECT 1 FROM ca_0859_turn e WHERE e.office_id = pl.office_id AND NOT e.future));

-- Paul McDonogh: last day 2026-11-19, before the successor started
UPDATE essentials.office_terms SET term_end = '2026-11-19', how_ended = 'resigned' WHERE id = '2e872a3a-f063-4725-8640-cf940d4ad463' AND term_end IS NULL;
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0859: ' || src, how, prec, ended) FROM ca_0859_turn WHERE NOT future;
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id IN (SELECT office_id FROM ca_0859_turn WHERE NOT future);
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0859: ' || src, how, prec, ended) FROM ca_0859_turn WHERE future;


DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0859_people;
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

-- P2: everything landed, and each seat has the holder and start we mean, today and on January 20.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0859_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 80 THEN RAISE EXCEPTION 'CA_0859 P2: % of 80 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_starts pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 73 THEN RAISE EXCEPTION 'CA_0859 P2: % of 73 staying officials still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant WHERE NOT pl.future;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0859 P2: % of 5 newcomers hold their seat today, unflagged', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid WHERE pl.future;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0859 P2: % January winners already show as holders', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id IS NOT NULL WHERE pl.future;
  IF n <> 19 THEN RAISE EXCEPTION 'CA_0859 P2: % of 19 January seats have a holder today', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_turn pl JOIN essentials.office_holders_as_of('2027-01-20') h ON h.office_id = pl.office_id AND h.politician_id = pl.new_pid
   WHERE pl.future OR NOT EXISTS (SELECT 1 FROM ca_0859_turn e WHERE e.office_id = pl.office_id AND e.future);
  IF n <> 24 THEN RAISE EXCEPTION 'CA_0859 P2: % of 24 seats have the right person on 2027-01-20', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_early e JOIN essentials.office_terms t ON t.office_id = e.office_id AND t.politician_id = e.politician_id AND t.term_start = e.first_start AND t.term_end = e.stored_start - 1;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0859 P2: % of 2 earlier rows landed', n; END IF;
  SELECT count(*) INTO n FROM ca_0859_merge g JOIN essentials.office_current_holder h ON h.office_id = g.new_office JOIN essentials.politicians p ON p.id = h.politician_id AND p.full_name = g.full_name
   WHERE NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.id = g.old_office);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0859 P2: % of 2 cabinet offices are merged', n; END IF;
END $$;

COMMIT;
