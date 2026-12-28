-- CA_0804 — Maine: office contact details for 83 legislators who took office in December 2026, and three race links.
--
-- SOURCES, READ 2026-12-28 BY curl
--   * House: each member's own page, legislature.maine.gov/house/MemberProfiles/Details/<n>, matched on district number and
--     surname (the three tribal members on their nation and surname): email, page.
--   * Senate: legislature.maine.gov/district<n>: email, State House phone, page. The link to a party caucus site is not used.
--   * Addresses: the State House mailing address the site gives for each chamber.
-- LEFT OUT ON PURPOSE
--   * House "Home Phone" and "Cell Phone" numbers, and "Work Phone" numbers outside the State House exchange (287): those
--     are the member's home or private employer, not the office.
--   * Kimberly Pomerleau's phone: her page prints 287-1515, the number on the other caucus's pages.
-- OUTGOING MEMBERS: none of the predecessors has a stored contact, address, email or page, so nothing is removed.
-- RACE LINKS: the November 2026 candidate rows of Kerryl Clement (House 96), Elizabeth D. Bosworth (Senate 18) and Abigail
--   Geer (House 86) had politician_id NULL. Each now points to the person seated.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0804)' and the addresses of the same people, and undo the extra step below.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('03b5c16a-00c4-4011-9c47-a572453bbb88', 'Kiernan Innes Majerus-Collins', 'legislature.maine.gov/house/MemberProfiles/Details/3167, read 2026-12-28 (CA_0804)', NULL, 'kiernan.majerus-collins@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3167'),
  ('071439db-cea8-4bbb-bbab-3cee17e724f2', 'Charlotte Nutt', 'legislature.maine.gov/house/MemberProfiles/Details/3154, read 2026-12-28 (CA_0804)', NULL, 'charlotte.nutt@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3154'),
  ('08382b8f-4882-431e-8cc4-fd84e011d9bf', 'Marissa L. Tasker', 'legislature.maine.gov/house/MemberProfiles/Details/3190, read 2026-12-28 (CA_0804)', NULL, 'marissa.tasker@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3190'),
  ('0a7b6815-1de1-45ac-947f-be209e5cb30f', 'Anthony Bouchard', 'legislature.maine.gov/house/MemberProfiles/Details/3194, read 2026-12-28 (CA_0804)', NULL, 'anthony.bouchard@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3194'),
  ('0fca3aac-7fca-4542-a305-b6293f8d39b0', 'Michael D. Perkins', 'legislature.maine.gov/house/MemberProfiles/Details/125, read 2026-12-28 (CA_0804)', NULL, 'mike.perkins@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/125'),
  ('1046d65a-6e62-4cf4-9b92-3e69bfe0c477', 'Eric James Nathanson', 'legislature.maine.gov/house/MemberProfiles/Details/3181, read 2026-12-28 (CA_0804)', NULL, 'eric.nathanson@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3181'),
  ('124c71b6-db6d-42ce-bd08-998aee1030a4', 'Jason J. Shedlock', 'legislature.maine.gov/house/MemberProfiles/Details/3179, read 2026-12-28 (CA_0804)', NULL, 'jason.shedlock@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3179'),
  ('13dfc2e4-0185-4875-a0a9-8a3688988062', 'Christopher A. Easton', 'legislature.maine.gov/house/MemberProfiles/Details/3160, read 2026-12-28 (CA_0804)', NULL, 'christopher.easton@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3160'),
  ('15aae740-a2c5-5a38-ba59-476247450946', 'Jim Sappier', 'legislature.maine.gov/house/MemberProfiles/Details/3193, read 2026-12-28 (CA_0804)', NULL, 'james.sappier@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3193'),
  ('17216245-dd5a-4ad4-9561-cf38215d9477', 'David Giles', 'legislature.maine.gov/house/MemberProfiles/Details/3146, read 2026-12-28 (CA_0804)', NULL, 'david.giles@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3146'),
  ('17d0931e-c9e1-436d-a2af-c72550575db5', 'Douglas C. Carlisle Jr.', 'legislature.maine.gov/house/MemberProfiles/Details/3143, read 2026-12-28 (CA_0804)', NULL, 'douglas.carlisle@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3143'),
  ('19632f04-2218-4f98-be27-495b90d5f5b9', 'Charles Tilburg', 'legislature.maine.gov/house/MemberProfiles/Details/3184, read 2026-12-28 (CA_0804)', NULL, 'charles.tilburg@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3184'),
  ('1ab95b8e-d718-4d36-a461-c7cf9d73b364', 'Jamie K. Newton', 'legislature.maine.gov/house/MemberProfiles/Details/3185, read 2026-12-28 (CA_0804)', NULL, 'jamie.newton@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3185'),
  ('231eeabd-037c-4441-959a-63b239b898eb', 'Maura H. Pillsbury', 'legislature.maine.gov/house/MemberProfiles/Details/3169, read 2026-12-28 (CA_0804)', NULL, 'maura.pillsbury@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3169'),
  ('26931a0b-1fef-4e37-9d6a-ea5a1dfeb279', 'Mallory Cook', 'legislature.maine.gov/house/MemberProfiles/Details/3191, read 2026-12-28 (CA_0804)', NULL, 'mallory.cook@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3191'),
  ('2c2b5fe6-2638-4a04-9eef-70148759590f', 'Trent E. Vellella', 'legislature.maine.gov/house/MemberProfiles/Details/3155, read 2026-12-28 (CA_0804)', NULL, 'trent.vellella@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3155'),
  ('2dc6e25f-10e3-4bb7-8f61-a33a4d8c87ff', 'Victoria P. Kornfield', 'legislature.maine.gov/house/MemberProfiles/Details/97, read 2026-12-28 (CA_0804)', NULL, 'victoria.kornfield@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/97'),
  ('311e6209-23ae-451d-9a63-c0ab73ccdc3a', 'R. Melissa Winslow', 'legislature.maine.gov/house/MemberProfiles/Details/3171, read 2026-12-28 (CA_0804)', NULL, 'melissa.winslow@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3171'),
  ('3182dde3-dcd7-41be-a120-be3301e17359', 'Adrienne Volpe', 'legislature.maine.gov/house/MemberProfiles/Details/3163, read 2026-12-28 (CA_0804)', NULL, 'adrienne.volpe@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3163'),
  ('356cedbc-bc50-4af6-bd4b-98f0a2c6b028', 'Joshua D. Gerritsen', 'legislature.maine.gov/house/MemberProfiles/Details/3150, read 2026-12-28 (CA_0804)', NULL, 'joshua.gerritsen@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3150'),
  ('36940e51-e8ce-4b13-9e8d-9f3ea549bbe3', 'Shawn M. Dixon', 'legislature.maine.gov/house/MemberProfiles/Details/3158, read 2026-12-28 (CA_0804)', NULL, 'shawn.dixon@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3158'),
  ('37687fd9-cee1-46ce-ae23-052bc1fec157', 'Andrew R. Torbett', 'legislature.maine.gov/house/MemberProfiles/Details/3147, read 2026-12-28 (CA_0804)', NULL, 'andrew.torbett@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3147'),
  ('38608ceb-2f97-4e42-bf13-4682dfa43517', 'Alexandros Orestis', 'legislature.maine.gov/house/MemberProfiles/Details/3192, read 2026-12-28 (CA_0804)', NULL, 'alexandros.orestis@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3192'),
  ('3a643bee-4ea3-4de3-84af-2bb92401e491', 'Pamela B. Hart', 'legislature.maine.gov/house/MemberProfiles/Details/3166, read 2026-12-28 (CA_0804)', NULL, 'pamela.hart@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3166'),
  ('3cf48377-abcc-4221-9ee8-b7c8a8937149', 'Kristin T. Davis', 'legislature.maine.gov/house/MemberProfiles/Details/3189, read 2026-12-28 (CA_0804)', NULL, 'kristin.davis@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3189'),
  ('48838c51-be9a-4b36-9419-043c0f4d457d', 'Thomas Arthur Hart Jr.', 'legislature.maine.gov/house/MemberProfiles/Details/3145, read 2026-12-28 (CA_0804)', NULL, 'thomas.hart@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3145'),
  ('4ef9bb0c-8070-566d-8e84-950d3a7ff92c', 'Kerryl Clement', 'legislature.maine.gov/house/MemberProfiles/Details/3168, read 2026-12-28 (CA_0804)', NULL, 'kerryl.clement@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3168'),
  ('4fcdb98d-b61f-499d-8d19-8f9462c907dd', 'Susan Bernard', 'legislature.maine.gov/house/MemberProfiles/Details/1445, read 2026-12-28 (CA_0804)', NULL, 'sue.bernard@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/1445'),
  ('55f33f21-6f47-49fd-94ab-7aa119beb96a', 'Bradley M. Youngs', 'legislature.maine.gov/house/MemberProfiles/Details/3172, read 2026-12-28 (CA_0804)', NULL, 'bradley.youngs@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3172'),
  ('598c79a0-8023-4212-8f33-f9202cb80ae5', 'Shawn Saindon', 'legislature.maine.gov/house/MemberProfiles/Details/3152, read 2026-12-28 (CA_0804)', NULL, 'shawn.saindon@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3152'),
  ('5dba6c3b-52c6-4e3e-a5c0-baeb17a5ca45', 'Maureen AuCoin', 'legislature.maine.gov/house/MemberProfiles/Details/3156, read 2026-12-28 (CA_0804)', NULL, 'maureen.aucoin@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3156'),
  ('6899bb77-e851-57ab-9a9c-3b7479502619', 'Abigail Geer', 'legislature.maine.gov/house/MemberProfiles/Details/3164, read 2026-12-28 (CA_0804)', NULL, 'abigail.geer@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3164'),
  ('696a2f4c-f3a9-4e76-83ef-12a1b7b178d5', 'Sean M. Mahoney', 'legislature.maine.gov/house/MemberProfiles/Details/3175, read 2026-12-28 (CA_0804)', NULL, 'sean.mahoney@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3175'),
  ('6e8dd209-c272-4318-916d-c9c5c6add5be', 'Dana N. Staples', 'legislature.maine.gov/house/MemberProfiles/Details/3165, read 2026-12-28 (CA_0804)', NULL, 'dana.staples@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3165'),
  ('7e72cc0f-8d0f-45af-aa9e-fde2b816942f', 'Clinton E. Collamore', 'legislature.maine.gov/house/MemberProfiles/Details/1498, read 2026-12-28 (CA_0804)', NULL, 'clinton.collamore@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/1498'),
  ('7f7b4945-cdae-44f9-8ffd-684b2b467af9', 'Michael P. Dixon', 'legislature.maine.gov/house/MemberProfiles/Details/3178, read 2026-12-28 (CA_0804)', NULL, 'michael.dixon@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3178'),
  ('8036b015-0e65-47d2-a091-f2756cc77439', 'Andrew J. Zarro', 'legislature.maine.gov/house/MemberProfiles/Details/3177, read 2026-12-28 (CA_0804)', NULL, 'andrew.zarro@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3177'),
  ('81db75c5-8c48-40f3-8cb1-7220def31e72', 'Russell J. Black', 'legislature.maine.gov/house/MemberProfiles/Details/22, read 2026-12-28 (CA_0804)', NULL, 'russell.black@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/22'),
  ('86857b45-a373-4ba6-b047-1e9fd5b31d11', 'Karin Orenstein', 'legislature.maine.gov/house/MemberProfiles/Details/3170, read 2026-12-28 (CA_0804)', NULL, 'karin.orenstein@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3170'),
  ('86871760-149b-44c7-97f2-cc5b2d110148', 'Jonathan Lee Kinney', 'legislature.maine.gov/house/MemberProfiles/Details/95, read 2026-12-28 (CA_0804)', NULL, 'jonathan.kinney@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/95'),
  ('88a73bc2-4e39-4e64-b11b-943e73f25501', 'Dale John Crafts', 'legislature.maine.gov/house/MemberProfiles/Details/199, read 2026-12-28 (CA_0804)', NULL, 'dale.crafts@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/199'),
  ('890f3709-0124-403b-baf7-a2e50a1065c2', 'Lucy Louisa Perkins', 'legislature.maine.gov/house/MemberProfiles/Details/3180, read 2026-12-28 (CA_0804)', NULL, 'lucy.perkins@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3180'),
  ('8c2314e7-0fd2-477c-bdd5-e1cedf611f2a', 'Jennifer F. Mayher', 'legislature.maine.gov/house/MemberProfiles/Details/3153, read 2026-12-28 (CA_0804)', NULL, 'jennifer.mayher@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3153'),
  ('8d66667b-aa90-43b0-95e6-74a17aa43271', 'Austin Theriault', 'legislature.maine.gov/house/MemberProfiles/Details/1453, read 2026-12-28 (CA_0804)', NULL, 'austin.theriault@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/1453'),
  ('9546168b-700a-4bee-ae02-a0438269d568', 'Marc A. Boisse', 'legislature.maine.gov/house/MemberProfiles/Details/3186, read 2026-12-28 (CA_0804)', NULL, 'marc.boisse@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3186'),
  ('9a358472-ddfa-451e-b7a5-3b3295f55ea6', 'April Fournier', 'legislature.maine.gov/house/MemberProfiles/Details/3176, read 2026-12-28 (CA_0804)', NULL, 'april.fournier@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3176'),
  ('9cb8a92f-9016-4347-ac0f-03b3c7ee5e63', 'Joseph A. Campbell', 'legislature.maine.gov/house/MemberProfiles/Details/3173, read 2026-12-28 (CA_0804)', NULL, 'joseph.campbell@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3173'),
  ('a1e71528-368e-59e0-ba13-9d48b253c460', 'Rena Newell', 'legislature.maine.gov/house/MemberProfiles/Details/1193, read 2026-12-28 (CA_0804)', NULL, 'rena.newell@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/1193'),
  ('a49b7aee-f0d5-4211-811d-129ed685f22b', 'H. Scott Landry', 'legislature.maine.gov/house/MemberProfiles/Details/1374, read 2026-12-28 (CA_0804)', NULL, 'scott.landry@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/1374'),
  ('a849392b-633f-478c-85ca-307cb3afe5ba', 'Douglas Andrew Thomas', 'legislature.maine.gov/house/MemberProfiles/Details/404, read 2026-12-28 (CA_0804)', NULL, 'thomas.douglas@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/404'),
  ('aa9b7a50-036c-40f8-8332-c3376374bdf1', 'Ayn Hanselmann', 'legislature.maine.gov/house/MemberProfiles/Details/3187, read 2026-12-28 (CA_0804)', NULL, 'ayn.hanselmann@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3187'),
  ('b4f14349-7af1-4b0c-80ff-5a657664d822', 'Katrina Couch Ray-Saulis', 'legislature.maine.gov/house/MemberProfiles/Details/3157, read 2026-12-28 (CA_0804)', NULL, 'katrina.ray-saulis@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3157'),
  ('ba4294c8-63e7-47c5-8710-96a475a493ab', 'Seven R. Siegel', 'legislature.maine.gov/house/MemberProfiles/Details/3174, read 2026-12-28 (CA_0804)', NULL, 'seven.siegel@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3174'),
  ('baa09d2e-6fb0-40e6-87a2-743e041e0141', 'Jantzen Stephen Craine', 'legislature.maine.gov/house/MemberProfiles/Details/3144, read 2026-12-28 (CA_0804)', NULL, 'jantzen.craine@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3144'),
  ('bd75c0e9-d066-42a1-94d2-68289fe2325f', 'Madison Crissey Cook', 'legislature.maine.gov/house/MemberProfiles/Details/3149, read 2026-12-28 (CA_0804)', NULL, 'madison.cook@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3149'),
  ('bdb9ee76-0685-40cf-aa3d-95d69d221afe', 'Ernest M. Fitts IV', 'legislature.maine.gov/house/MemberProfiles/Details/3159, read 2026-12-28 (CA_0804)', NULL, 'ernest.fitts@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3159'),
  ('c010a3fc-45d8-46fd-bc8b-1b8a2ac0b3c8', 'Shawn L. Lancaster', 'legislature.maine.gov/house/MemberProfiles/Details/3148, read 2026-12-28 (CA_0804)', NULL, 'shawn.lancaster@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3148'),
  ('c33eaac9-f238-45eb-a56b-78fbed3aa459', 'Rhiannon Corey Hampson', 'legislature.maine.gov/house/MemberProfiles/Details/3151, read 2026-12-28 (CA_0804)', NULL, 'rhiannon.hampson@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3151'),
  ('d435e628-4145-41c3-9dc4-4ff2b91b9acf', 'Stacey K. Guerin', 'legislature.maine.gov/house/MemberProfiles/Details/76, read 2026-12-28 (CA_0804)', NULL, 'stacey.guerin@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/76'),
  ('dad87b8f-46d8-4836-bd9c-4ab5f6c7c929', 'Robert James Kelly', 'legislature.maine.gov/house/MemberProfiles/Details/3182, read 2026-12-28 (CA_0804)', NULL, 'robert.kelly@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3182'),
  ('dd9b2181-56c8-49f2-804f-21c3ca17c66b', 'Timothy J. Becker', 'legislature.maine.gov/house/MemberProfiles/Details/3162, read 2026-12-28 (CA_0804)', NULL, 'timothy.becker@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3162'),
  ('e2859ce2-0c2a-4876-a3cb-6699ca3b1322', 'Karen A. Gerrish', 'legislature.maine.gov/house/MemberProfiles/Details/69, read 2026-12-28 (CA_0804)', '(207) 287-1440', 'karen.gerrish@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/69'),
  ('f2be87b5-652b-4d9d-9a1d-7e03755bc1d5', 'Lisa Joy Pratt', 'legislature.maine.gov/house/MemberProfiles/Details/3183, read 2026-12-28 (CA_0804)', NULL, 'lisa.pratt@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3183'),
  ('f6c4c795-fac0-4b57-8b6e-0ae57515f941', 'Jeffrey L. Timberlake', 'legislature.maine.gov/house/MemberProfiles/Details/52, read 2026-12-28 (CA_0804)', NULL, 'jeffrey.timberlake@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/52'),
  ('f709a7e4-8963-408d-90f2-be4e2f4e3456', 'John R. Henkelman', 'legislature.maine.gov/house/MemberProfiles/Details/3188, read 2026-12-28 (CA_0804)', NULL, 'john.henkelman@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3188'),
  ('f8ed8fef-9890-48cf-9489-9107ed5b9737', 'Christopher Alfred Lewey', 'legislature.maine.gov/house/MemberProfiles/Details/3161, read 2026-12-28 (CA_0804)', NULL, 'christopher.lewey@legislature.maine.gov', 'https://legislature.maine.gov/house/MemberProfiles/Details/3161'),
  ('3a5abb5e-e742-4d99-94e9-5330c32f7cf4', 'Lucien Daigle', 'legislature.maine.gov/district1, read 2026-12-28 (CA_0804)', '(207) 287-1505', 'lucien.daigle@legislature.maine.gov', 'https://legislature.maine.gov/district1'),
  ('e7dc0018-503f-447c-8a67-7486baf6c06f', 'Joel R. Stetkis', 'legislature.maine.gov/district3, read 2026-12-28 (CA_0804)', '(207) 287-1505', 'joel.stetkis@legislature.maine.gov', 'https://legislature.maine.gov/district3'),
  ('84f4f54e-6b77-4094-b6bd-d2304b919160', 'Chad Perkins', 'legislature.maine.gov/district4, read 2026-12-28 (CA_0804)', '(207) 287-1505', 'chad.perkins@legislature.maine.gov', 'https://legislature.maine.gov/district4'),
  ('80747346-be87-4d1b-9bf6-9ee80356ba7f', 'Elizabeth Caruso', 'legislature.maine.gov/district5, read 2026-12-28 (CA_0804)', '(207) 287-1505', 'elizabeth.caruso@legislature.maine.gov', 'https://legislature.maine.gov/district5'),
  ('993299cd-a7b5-4246-a8f2-57e6eb7df1b9', 'Billy Bob Faulkingham', 'legislature.maine.gov/district6, read 2026-12-28 (CA_0804)', '(207) 287-1505', 'william.faulkingham@legislature.maine.gov', 'https://legislature.maine.gov/district6'),
  ('74eb8c85-b789-4767-bdd1-206009b7cd11', 'Amy Roeder', 'legislature.maine.gov/district9, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'amy.roeder@legislature.maine.gov', 'https://legislature.maine.gov/district9'),
  ('0bd82de2-6f06-4775-a716-cfa6568671ef', 'Ann Matlack', 'legislature.maine.gov/district12, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'ann.matlack@legislature.maine.gov', 'https://legislature.maine.gov/district12'),
  ('5f407cba-c7be-4b9e-9283-0ae4484761c8', 'Amanda Ann Heath', 'legislature.maine.gov/district15, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'amanda.heath@legislature.maine.gov', 'https://legislature.maine.gov/district15'),
  ('9b3aaf98-7365-4df9-a93a-cb7d48f7666e', 'Patric Aaron Moore', 'legislature.maine.gov/district16, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'patric.moore@legislature.maine.gov', 'https://legislature.maine.gov/district16'),
  ('b43d9033-090f-4fea-9000-7f7360dbd0e6', 'Richard Mason', 'legislature.maine.gov/district17, read 2026-12-28 (CA_0804)', '(207) 287-1505', 'rick.mason@legislature.maine.gov', 'https://legislature.maine.gov/district17'),
  ('5cbaa699-7d21-55b2-bf68-79a5ff3062c1', 'Elizabeth D. Bosworth', 'legislature.maine.gov/district18, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'elizabeth.bosworth@legislature.maine.gov', 'https://legislature.maine.gov/district18'),
  ('fd923e47-973f-4dc4-8bc4-2acea7134614', 'Michael R. Scott', 'legislature.maine.gov/district20, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'michael.scott@legislature.maine.gov', 'https://legislature.maine.gov/district20'),
  ('13c3ce86-c131-42a7-bb45-3b5faabb646d', 'Shanna Cox', 'legislature.maine.gov/district21, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'shanna.cox@legislature.maine.gov', 'https://legislature.maine.gov/district21'),
  ('496cc607-2296-4a7c-b2a0-0d56210805fd', 'Kimberly Pomerleau', 'legislature.maine.gov/district22, read 2026-12-28 (CA_0804)', NULL, 'kimberly.pomerleau@legislature.maine.gov', 'https://legislature.maine.gov/district22'),
  ('24e1ccb6-7ac1-4d98-a35f-d73c347dd906', 'Sophia Warren', 'legislature.maine.gov/district30, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'sophie.warren@legislature.maine.gov', 'https://legislature.maine.gov/district30'),
  ('18b11787-c861-4996-aba5-3b863ea33b1d', 'Daniel Sayre', 'legislature.maine.gov/district34, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'daniel.sayre@legislature.maine.gov', 'https://legislature.maine.gov/district34'),
  ('ee8f52bc-ad53-4abf-b136-3898ead3e41b', 'Michele Meyer', 'legislature.maine.gov/district35, read 2026-12-28 (CA_0804)', '(207) 287-1515', 'michele.meyer@legislature.maine.gov', 'https://legislature.maine.gov/district35');
CREATE TEMP TABLE _a (pid uuid, a1 text, a2 text, st text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _a VALUES
  ('03b5c16a-00c4-4011-9c47-a572453bbb88', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('071439db-cea8-4bbb-bbab-3cee17e724f2', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('08382b8f-4882-431e-8cc4-fd84e011d9bf', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('0a7b6815-1de1-45ac-947f-be209e5cb30f', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('0fca3aac-7fca-4542-a305-b6293f8d39b0', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('1046d65a-6e62-4cf4-9b92-3e69bfe0c477', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('124c71b6-db6d-42ce-bd08-998aee1030a4', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('13dfc2e4-0185-4875-a0a9-8a3688988062', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('15aae740-a2c5-5a38-ba59-476247450946', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('17216245-dd5a-4ad4-9561-cf38215d9477', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('17d0931e-c9e1-436d-a2af-c72550575db5', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('19632f04-2218-4f98-be27-495b90d5f5b9', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('1ab95b8e-d718-4d36-a461-c7cf9d73b364', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('231eeabd-037c-4441-959a-63b239b898eb', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('26931a0b-1fef-4e37-9d6a-ea5a1dfeb279', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('2c2b5fe6-2638-4a04-9eef-70148759590f', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('2dc6e25f-10e3-4bb7-8f61-a33a4d8c87ff', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('311e6209-23ae-451d-9a63-c0ab73ccdc3a', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('3182dde3-dcd7-41be-a120-be3301e17359', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('356cedbc-bc50-4af6-bd4b-98f0a2c6b028', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('36940e51-e8ce-4b13-9e8d-9f3ea549bbe3', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('37687fd9-cee1-46ce-ae23-052bc1fec157', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('38608ceb-2f97-4e42-bf13-4682dfa43517', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('3a643bee-4ea3-4de3-84af-2bb92401e491', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('3cf48377-abcc-4221-9ee8-b7c8a8937149', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('48838c51-be9a-4b36-9419-043c0f4d457d', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('4ef9bb0c-8070-566d-8e84-950d3a7ff92c', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('4fcdb98d-b61f-499d-8d19-8f9462c907dd', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('55f33f21-6f47-49fd-94ab-7aa119beb96a', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('598c79a0-8023-4212-8f33-f9202cb80ae5', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('5dba6c3b-52c6-4e3e-a5c0-baeb17a5ca45', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('6899bb77-e851-57ab-9a9c-3b7479502619', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('696a2f4c-f3a9-4e76-83ef-12a1b7b178d5', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('6e8dd209-c272-4318-916d-c9c5c6add5be', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('7e72cc0f-8d0f-45af-aa9e-fde2b816942f', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('7f7b4945-cdae-44f9-8ffd-684b2b467af9', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('8036b015-0e65-47d2-a091-f2756cc77439', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('81db75c5-8c48-40f3-8cb1-7220def31e72', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('86857b45-a373-4ba6-b047-1e9fd5b31d11', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('86871760-149b-44c7-97f2-cc5b2d110148', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('88a73bc2-4e39-4e64-b11b-943e73f25501', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('890f3709-0124-403b-baf7-a2e50a1065c2', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('8c2314e7-0fd2-477c-bdd5-e1cedf611f2a', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('8d66667b-aa90-43b0-95e6-74a17aa43271', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('9546168b-700a-4bee-ae02-a0438269d568', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('9a358472-ddfa-451e-b7a5-3b3295f55ea6', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('9cb8a92f-9016-4347-ac0f-03b3c7ee5e63', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('a1e71528-368e-59e0-ba13-9d48b253c460', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('a49b7aee-f0d5-4211-811d-129ed685f22b', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('a849392b-633f-478c-85ca-307cb3afe5ba', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('aa9b7a50-036c-40f8-8332-c3376374bdf1', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('b4f14349-7af1-4b0c-80ff-5a657664d822', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('ba4294c8-63e7-47c5-8710-96a475a493ab', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('baa09d2e-6fb0-40e6-87a2-743e041e0141', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('bd75c0e9-d066-42a1-94d2-68289fe2325f', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('bdb9ee76-0685-40cf-aa3d-95d69d221afe', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('c010a3fc-45d8-46fd-bc8b-1b8a2ac0b3c8', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('c33eaac9-f238-45eb-a56b-78fbed3aa459', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('d435e628-4145-41c3-9dc4-4ff2b91b9acf', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('dad87b8f-46d8-4836-bd9c-4ab5f6c7c929', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('dd9b2181-56c8-49f2-804f-21c3ca17c66b', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('e2859ce2-0c2a-4876-a3cb-6699ca3b1322', '2 State House Station', '', 'ME', '04333-0002', '(207) 287-1440'),
  ('f2be87b5-652b-4d9d-9a1d-7e03755bc1d5', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('f6c4c795-fac0-4b57-8b6e-0ae57515f941', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('f709a7e4-8963-408d-90f2-be4e2f4e3456', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('f8ed8fef-9890-48cf-9489-9107ed5b9737', '2 State House Station', '', 'ME', '04333-0002', ''),
  ('3a5abb5e-e742-4d99-94e9-5330c32f7cf4', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1505'),
  ('e7dc0018-503f-447c-8a67-7486baf6c06f', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1505'),
  ('84f4f54e-6b77-4094-b6bd-d2304b919160', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1505'),
  ('80747346-be87-4d1b-9bf6-9ee80356ba7f', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1505'),
  ('993299cd-a7b5-4246-a8f2-57e6eb7df1b9', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1505'),
  ('74eb8c85-b789-4767-bdd1-206009b7cd11', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('0bd82de2-6f06-4775-a716-cfa6568671ef', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('5f407cba-c7be-4b9e-9283-0ae4484761c8', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('9b3aaf98-7365-4df9-a93a-cb7d48f7666e', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('b43d9033-090f-4fea-9000-7f7360dbd0e6', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1505'),
  ('5cbaa699-7d21-55b2-bf68-79a5ff3062c1', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('fd923e47-973f-4dc4-8bc4-2acea7134614', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('13c3ce86-c131-42a7-bb45-3b5faabb646d', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('496cc607-2296-4a7c-b2a0-0d56210805fd', '3 State House Station', '', 'ME', '04333-0003', ''),
  ('24e1ccb6-7ac1-4d98-a35f-d73c347dd906', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('18b11787-c861-4996-aba5-3b863ea33b1d', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515'),
  ('ee8f52bc-ad53-4abf-b136-3898ead3e41b', '3 State House Station', '', 'ME', '04333-0003', '(207) 287-1515');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'me'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 83 THEN RAISE EXCEPTION 'CA_0804 P1: % of 83 people are seated in ME under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', st, zip, phone, '' FROM _a;

DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.race_candidates rc SET politician_id = v.pid
    FROM (VALUES ('Kerryl Lee Clement', 'State House District 96', 'Kerryl Clement'),
                 ('Elizabeth D. Bosworth', 'State Senate District 18', 'Elizabeth D. Bosworth'),
                 ('Abigail N. Geer', 'State House District 86', 'Abigail Geer')) w(cand, seat, nm)
    JOIN LATERAL (SELECT c.pid, o.id AS office_id FROM _c c JOIN essentials.office_current_holder h ON h.politician_id = c.pid
                    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
                   WHERE c.nm = w.nm AND d.label = w.seat) v ON true
    JOIN essentials.races r ON r.office_id = v.office_id
    JOIN essentials.elections e ON e.id = r.election_id AND e.election_date BETWEEN '2026-10-01' AND '2026-12-31'
   WHERE rc.race_id = r.id AND rc.full_name = w.cand AND rc.politician_id IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0804: linked % candidate rows, expected 3', n; END IF;
END $$;

DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0804)';
  IF (n, ph, em, wb) IS DISTINCT FROM (83, 17, 83, 83) THEN RAISE EXCEPTION 'CA_0804 V1: % contacts, % phones, % emails, % pages; expected 83, 17, 83, 83', n, ph, em, wb; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _c);
  IF n <> 83 THEN RAISE EXCEPTION 'CA_0804 V2: % addresses, expected 83', n; END IF;
  RAISE NOTICE 'CA_0804: 83 contacts and 83 addresses added';
END $$;

COMMIT;
