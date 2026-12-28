-- CA_0805 — Florida: office contact details for 52 legislators who took office 2026-11-04.
--
-- SOURCES, READ 2026-12-28 BY curl, each member's own page, matched on chamber, district number and surname
--   * Senate: www.flsenate.gov/Senators/2026-2028/S<n>: email, Tallahassee office phone, every office address shown.
--   * House: www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=<n>: page. The House publishes no member email.
--     Only Amy Trask's and Anthony Bonna's pages list a district office; the others show none yet, so phone stays empty.
-- OUTGOING MEMBERS: none of the predecessors has a stored contact, address, email or page, so nothing is removed.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0805)' and the addresses of the same people.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('029c0257-e2df-5875-88f7-4a623075cc38', 'Mike Friend', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5099&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5099&LegislativeTermId=92'),
  ('05c131e2-2203-543a-a2c8-209798fa480c', 'Tricia E. Berry', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5081&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5081&LegislativeTermId=92'),
  ('0884556c-515d-5009-bbcc-49f733b16f10', 'Audrey Gibson', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=4263&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=4263&LegislativeTermId=92'),
  ('0f1b1d0d-8621-50b0-8527-005a44f5950e', 'Chris Nocco', 'www.flsenate.gov/Senators/2026-2028/S21, read 2026-12-28 (CA_0805)', '(850) 487-5021', 'nocco.chris.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S21'),
  ('0fcf4e26-04f1-5057-9dc8-51a42fa3c6c2', 'Lauren Book', 'www.flsenate.gov/Senators/2026-2028/S30, read 2026-12-28 (CA_0805)', '(850) 487-5030', 'book.lauren.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S30'),
  ('24cf941d-964e-54d7-8cbf-a928faf2071f', 'Jane Aman', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5097&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5097&LegislativeTermId=92'),
  ('2bed2861-0313-5f96-a046-f494c68eeffe', 'Michael Terence Ferguson', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5103&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5103&LegislativeTermId=92'),
  ('3312895f-9cf7-5c59-8056-aeca28a783e9', 'Kyandra Darling', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5084&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5084&LegislativeTermId=92'),
  ('34b3870e-e941-5be7-b8bc-a93e2afae16a', 'David Silvers', 'www.flsenate.gov/Senators/2026-2028/S26, read 2026-12-28 (CA_0805)', '(850) 487-5026', 'silvers.david.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S26'),
  ('3768ce2f-c566-5642-bf00-9b01937c6076', 'Lindsay Polega-Quigley', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5107&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5107&LegislativeTermId=92'),
  ('38c5db7d-2f62-52b3-b94c-32371a27453b', 'Todd Delmay', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5102&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5102&LegislativeTermId=92'),
  ('511a2e86-200d-54c3-877a-6a5b441f2a8f', 'Brian Hawkins', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5108&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5108&LegislativeTermId=92'),
  ('54684c30-9330-493f-af1a-57b993d5b5e9', 'James Buchanan', 'www.flsenate.gov/Senators/2026-2028/S22, read 2026-12-28 (CA_0805)', '(850) 487-5022', 'buchanan.james.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S22'),
  ('55ce7cff-4ae5-52f6-a725-28c7ef7bd502', 'Elizabeth Holmes', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5101&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5101&LegislativeTermId=92'),
  ('571708e7-e99e-556f-ba76-1259e924d686', 'Liesa Priddy', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5091&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5091&LegislativeTermId=92'),
  ('592afe31-a188-5c33-9cfc-d61e6a6a6e01', 'Eric Gray', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5093&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5093&LegislativeTermId=92'),
  ('5b8db7e2-ff08-5121-b15c-805c8a864290', 'August Mangeney', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5096&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5096&LegislativeTermId=92'),
  ('5c606d45-84fd-5d61-a5fb-4d49f577d17d', 'Felipe Sousa Lazaballet', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5119&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5119&LegislativeTermId=92'),
  ('74640141-c654-579d-8ae0-6936c1a646d6', 'Amy Trask', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5090&LegislativeTermId=92, read 2026-12-28 (CA_0805)', '(352) 496-3700', NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5090&LegislativeTermId=92'),
  ('76c17f87-37d4-543e-9457-59d1b8829418', 'Octavio Hernandez', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5110&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5110&LegislativeTermId=92'),
  ('7934d817-4547-543b-b2c6-d64ea6802974', 'Darryl Block', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5095&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5095&LegislativeTermId=92'),
  ('79436aba-f8a0-5aa1-a24e-3a7c12f078e4', 'Ashley Elizabeth Herrmann', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5100&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5100&LegislativeTermId=92'),
  ('7b982238-a480-5296-b1a2-b96181ec9a22', 'Gloria Romero Roses', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5105&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5105&LegislativeTermId=92'),
  ('8639e6e6-cc8e-575c-a5fa-b727bb8ac464', 'Luis Viera', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5074&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5074&LegislativeTermId=92'),
  ('8ac1110e-31ff-578c-ace1-dc1c93c80d64', 'John Lowndes', 'www.flsenate.gov/Senators/2026-2028/S10, read 2026-12-28 (CA_0805)', '(850) 487-5010', 'lowndes.john.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S10'),
  ('8afa684f-24de-56b0-9e08-9195ed27aada', 'Daphne D. Campbell', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=4522&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=4522&LegislativeTermId=92'),
  ('8d700d83-3068-58c3-ba85-0a7fd9e76244', 'Marshall Rawson', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5089&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5089&LegislativeTermId=92'),
  ('8da5c265-03bd-491d-8587-14b831425747', 'Ashley Viola Gantt', 'www.flsenate.gov/Senators/2026-2028/S34, read 2026-12-28 (CA_0805)', '(850) 487-5034', 'gantt.ashley.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S34'),
  ('94cf320c-7a06-5763-80a0-382bfd2fe45d', 'Lucia Baez-Geller', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5098&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5098&LegislativeTermId=92'),
  ('9e113606-c5ba-53b4-ae5b-12cbb12d5bac', 'Samuel Vilchez Santiago', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5109&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5109&LegislativeTermId=92'),
  ('aa82a1c2-781b-5691-85fa-1eb0ad73859b', 'Jordan G. Varnadore', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5078&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5078&LegislativeTermId=92'),
  ('aa8457ce-f1d8-5e75-8c15-a40e178e573e', 'James Bush III', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=4011&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=4011&LegislativeTermId=92'),
  ('aba06ffe-9e69-549d-8171-971d1037cfde', 'Matt Woodside', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5087&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5087&LegislativeTermId=92'),
  ('b2e3445e-02eb-5b62-bc43-093aba6880e1', 'Dan McDow', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5120&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5120&LegislativeTermId=92'),
  ('b578dccc-0f72-59ca-8754-c6d31c062643', 'Jon Maples', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5094&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5094&LegislativeTermId=92'),
  ('bc19cc1b-8ca5-5f1b-9307-27cf013b719d', 'Ryan Gill', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5077&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5077&LegislativeTermId=92'),
  ('c07df2de-139c-50b1-bd05-b1c091eaa2f2', 'Susan Frantz', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5080&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5080&LegislativeTermId=92'),
  ('c1e25722-c32b-4e01-a158-d3ac78533deb', 'Fentrice Driskell', 'www.flsenate.gov/Senators/2026-2028/S16, read 2026-12-28 (CA_0805)', '(850) 487-5016', 'driskell.fentrice.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S16'),
  ('c6076f14-5719-594e-b28e-e0bd020da16f', 'Jacqueline Coffie-Leeks', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5082&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5082&LegislativeTermId=92'),
  ('c831c480-8a74-491b-9a30-0342c84f1d8e', 'Lauren Melo', 'www.flsenate.gov/Senators/2026-2028/S28, read 2026-12-28 (CA_0805)', '(850) 487-5028', 'melo.lauren.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S28'),
  ('ccb5e1a1-b0b6-59c7-bae1-675fa8cc4968', 'Jon Fay', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5076&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5076&LegislativeTermId=92'),
  ('d3bd1e23-91de-50f6-b5f9-e89599ca3979', 'Nick Pachota', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5079&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5079&LegislativeTermId=92'),
  ('d58769f1-c6ac-5e63-ba4c-5c8f9b926fa5', 'Anthony Nieves', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5085&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5085&LegislativeTermId=92'),
  ('d7adfa54-2dd1-5b47-9658-c5a6cfff0e01', 'Ashley Perez-Biliskov', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5086&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5086&LegislativeTermId=92'),
  ('d8e04f97-9a7a-56e8-868f-c9f3a13d7845', 'Anthony Bonna', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5092&LegislativeTermId=92, read 2026-12-28 (CA_0805)', '(772) 403-9560', NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5092&LegislativeTermId=92'),
  ('e1cc0c96-2662-5461-81ce-a3604263c8e8', 'Jake Johansson', 'www.flsenate.gov/Senators/2026-2028/S8, read 2026-12-28 (CA_0805)', '(850) 487-5008', 'johansson.jake.web@flsenate.gov', 'https://www.flsenate.gov/Senators/2026-2028/S8'),
  ('ef1346c1-1d9d-5ec9-9767-5057f397eed7', 'Terrance Freeman', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5083&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5083&LegislativeTermId=92'),
  ('f6dabace-a344-53ba-a2d3-a5c3d9cf5f3c', 'Nik Dean', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5104&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5104&LegislativeTermId=92'),
  ('f9c6cb5e-87a6-5c61-bc18-6fd9562184b1', 'Jarod Fox', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5106&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5106&LegislativeTermId=92'),
  ('fb9f36e7-cbf1-5b05-a4e2-d758937647e8', 'Walter Price', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5075&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5075&LegislativeTermId=92'),
  ('fcf536f5-3262-5495-ba6b-9f699babfcaa', 'Jacquelyn Randall', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5088&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5088&LegislativeTermId=92'),
  ('fdffcdd0-5a98-5ac0-a348-d90900e6fe1c', 'Luis Salazar', 'www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5073&LegislativeTermId=92, read 2026-12-28 (CA_0805)', NULL, NULL, 'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId=5073&LegislativeTermId=92');
CREATE TEMP TABLE _a (pid uuid, a1 text, a2 text, st text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _a VALUES
  ('0f1b1d0d-8621-50b0-8527-005a44f5950e', '3689 Tampa Road', 'Suite 329', 'FL', '34677', '(727) 771-2102'),
  ('0f1b1d0d-8621-50b0-8527-005a44f5950e', '312 Senate Building', '404 South Monroe Street', 'FL', '32399-1100', '(850) 487-5021'),
  ('0fcf4e26-04f1-5057-9dc8-51a42fa3c6c2', '218 Senate Building', '404 South Monroe Street', 'FL', '32399-1100', '(850) 487-5030'),
  ('34b3870e-e941-5be7-b8bc-a93e2afae16a', '216 Senate Building', '404 South Monroe Street', 'FL', '32399-1100', '(850) 487-5026'),
  ('54684c30-9330-493f-af1a-57b993d5b5e9', '50 Central Ave.', 'Suite 990 Unit 3', 'FL', '34236', '(941) 378-6309'),
  ('54684c30-9330-493f-af1a-57b993d5b5e9', '313 Senate Building', '404 South Monroe Street', 'FL', '32399-1100', '(850) 487-5022'),
  ('74640141-c654-579d-8ae0-6936c1a646d6', '2610 Northwest 43rd Street', 'Suite 2-B', 'FL', '32606-7422', '(352) 496-3700'),
  ('74640141-c654-579d-8ae0-6936c1a646d6', '353 South Court Street', '', 'FL', '32621-6519', ''),
  ('8ac1110e-31ff-578c-ace1-dc1c93c80d64', '224 Senate Building', '', 'FL', '', '(850) 487-5010'),
  ('8da5c265-03bd-491d-8587-14b831425747', '606 NW 183rd Street', '', 'FL', '33169', '(305) 493-6002'),
  ('8da5c265-03bd-491d-8587-14b831425747', '220 Senate Building', '404 South Monroe Street', 'FL', '32399-1100', '(850) 487-5034'),
  ('c1e25722-c32b-4e01-a158-d3ac78533deb', '13220 N. 56th Street', 'Ste. A', 'FL', '33617', '(727) 822-6828'),
  ('c1e25722-c32b-4e01-a158-d3ac78533deb', '226 Senate Building', '404 South Monroe Street', 'FL', '32399-1100', '(850) 487-5016'),
  ('c831c480-8a74-491b-9a30-0342c84f1d8e', '3299 Tamiami Trail East', 'Suite 203', 'FL', '34112', '(239) 417-6205'),
  ('c831c480-8a74-491b-9a30-0342c84f1d8e', '306 Senate Building', '404 South Monroe Street', 'FL', '32399-1100', '(850) 487-5028'),
  ('d8e04f97-9a7a-56e8-868f-c9f3a13d7845', '121 Southwest Port St. Lucie Boulevard', 'Suite 179', 'FL', '34984-5042', '(772) 403-9560'),
  ('e1cc0c96-2662-5461-81ce-a3604263c8e8', '315 Senate Building', '404 South Monroe Street', 'FL', '32399-1100', '(850) 487-5008');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'fl'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 52 THEN RAISE EXCEPTION 'CA_0805 P1: % of 52 people are seated in FL under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', st, zip, phone, '' FROM _a;


DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0805)';
  IF (n, ph, em, wb) IS DISTINCT FROM (52, 11, 9, 52) THEN RAISE EXCEPTION 'CA_0805 V1: % contacts, % phones, % emails, % pages; expected 52, 11, 9, 52', n, ph, em, wb; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _c);
  IF n <> 17 THEN RAISE EXCEPTION 'CA_0805 V2: % addresses, expected 17', n; END IF;
  RAISE NOTICE 'CA_0805: 52 contacts and 17 addresses added';
END $$;

COMMIT;
