BEGIN;

-- =============================================================================
-- CA_0833: 47 bodies (LA County college, library, health and water boards; Broward County and Fort Lauderdale FL): when each officer first took the seat they hold now
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0833 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
--   Most of these rows started at the newest re-election, because no earlier service was stored.
-- 1. 2 terms with no start get one: Kenneth Hooker 2022-11-15, Teresa Green 2022-11-15. OLD VALUES: term_start NULL, start_precision 'unknown'.
-- 2. 26 starts corrected or made exact. OLD VALUES -> new:
--     Ennette Morton (Long Beach Community College District): 2024-12-01 month -> 2024-12-18 day
--     Anastasia Foster (Santa Monica Community College District): 2024-12-01 month -> 2024-12-12 day
--     Tom Peters (Santa Monica Community College District): 2022-12-01 month -> 2022-12-05 day
--     Mariana Rios (Cerritos Community College District): 2024-12-01 month -> 2024-12-11 day
--     Yarisma Rocha (Rio Hondo Community College District): 2024-12-01 month -> 2024-12-13 day
--     James Aragon (Pasadena Area Community College District): 2024-01-01 year -> 2024-04-01 month
--     Steve Gibson (Pasadena Area Community College District): 2022-07-01 month -> 2022-07-13 day
--     Kristine Kwong (Pasadena Area Community College District): 2022-01-01 year -> 2022-07-13 day
--     Ryan Liu (Pasadena Area Community College District): 2024-01-01 year -> 2024-04-01 month
--     Alton Wang (Pasadena Area Community College District): 2022-01-01 year -> 2022-07-13 day
--     Darlene Trevino (Santa Clarita Community College District): 2024-12-01 month -> 2024-12-18 day
--     Fred Arnold (Santa Clarita Community College District): 2024-12-01 month -> 2024-12-18 day
--     Sharlene Johnson (Santa Clarita Community College District): 2024-12-01 month -> 2024-12-18 day
--     Robert McKinzie (Broward County): 2022-11-22 day -> 2022-11-29 day
--     Heather Moraitis (City of Fort Lauderdale): 2026-12-01 day -> 2026-11-17 day
--     Drew Mercy (Antelope Valley-East Kern Water Agency): 2022-12-01 month -> 2023-06-01 month
--     Jay Tremblay (Antelope Valley-East Kern Water Agency): 2025-01-01 year -> 2025-05-01 day
--     Debbie Dino (Palmdale Water District): 2025-08-01 month -> 2025-09-08 day
--     Dan Masnada (Santa Clarita Valley Water Agency): 2025-01-01 month -> 2025-01-07 day
--     Ken Cooper (Santa Clarita Valley Water Agency): 2025-01-01 month -> 2025-01-07 day
--     Dirk S. Marks (Santa Clarita Valley Water Agency): 2023-01-01 month -> 2023-01-03 day
--     Martha McFauls (Wrightwood Community Services District): 2024-12-01 month -> 2024-12-06 day
--     Rick J. Christensen (Wrightwood Community Services District): 2024-12-01 month -> 2024-12-06 day
--     Jeffery W. Johnson (Crescenta Valley Water District): 2022-12-01 month -> 2022-12-13 day
--     John Vrsalovich (Foothill Municipal Water District): 2023-07-01 month -> 2023-07-24 day
--     David Angelo (Pico Water District): 2022-12-01 month -> 2022-12-07 day
-- 3. 148 rows ADDED for unbroken service before the first term we held (which stays as it is; the new row ends the day before it):
--     Sonia Lopez (Compton Community College District): from 2013-12-17 (day)
--     Juanita Doplemore (Compton Community College District): from 2021-12-01 (month)
--     Brett Roberts (El Camino Community College District): from 2023-05-12 (day)
--     Nilo Vega Michelin (El Camino Community College District): from 2018-12-17 (day)
--     Trisha Murakawa (El Camino Community College District): from 2020-12-21 (day)
--     Katherine Steinbroner Maschler (El Camino Community College District): from 2020-12-21 (day)
--     Uduak-Joe Ntuk (Long Beach Community College District): from 2018-07-24 (day)
--     Vivian Malauulu (Long Beach Community College District): from 2016-07-18 (day)
--     Sunny Zia (Long Beach Community College District): from 2014-07-01 (month)
--     Andra Hoffman (Los Angeles Community College District): from 2015-07-08 (day)
--     Steven F. Veres (Los Angeles Community College District): from 2017-07-12 (day)
--     David Vela (Los Angeles Community College District): from 2018-06-08 (day)
--     Nichelle M. Henderson (Los Angeles Community College District): from 2020-12-01 (month)
--     Kelsey Iino (Los Angeles Community College District): from 2022-04-13 (day)
--     Margaret Quiñones-Perez (Santa Monica Community College District): from 2000-12-01 (month)
--     Sion Roy (Santa Monica Community College District): from 2018-12-11 (day)
--     Rob Rader (Santa Monica Community College District): from 2004-12-07 (day)
--     Mariana Pacheco (Cerritos Community College District): from 2020-12-16 (day)
--     Dawn Green (Cerritos Community College District): from 2022-11-16 (day)
--     James Cody Birkey (Cerritos Community College District): from 2017-06-21 (day)
--     Shin Liu (Cerritos Community College District): from 2014-12-10 (day)
--     Sandra Salazar (Cerritos Community College District): from 2012-12-12 (day)
--     Zurich Lewis (Cerritos Community College District): from 2014-12-10 (day)
--     Anthony W. Contreras (Citrus Community College District): from 2020-10-06 (day)
--     Laura J. Bollinger (Citrus Community College District): from 2020-12-15 (day)
--     Cheryl Alexander (Citrus Community College District): from 2021-12-14 (day)
--     Peter Hidalgo (Mt. San Antonio Community College District): from 2020-12-16 (day)
--     Gary Chow (Mt. San Antonio Community College District): from 2018-06-13 (day)
--     Laura Santos (Mt. San Antonio Community College District): from 2013-12-11 (day)
--     Robert F. Hidalgo (Mt. San Antonio Community College District): from 2013-12-11 (day)
--     Jay Chen (Mt. San Antonio Community College District): from 2015-12-09 (day)
--     Judy Chen Haggerty (Mt. San Antonio Community College District): from 2013-12-11 (day)
--     Manuel Baca (Mt. San Antonio Community College District): from 2015-12-09 (day)
--     Anais Medina Diaz (Rio Hondo Community College District): from 2021-03-24 (day)
--     Kristal Orozco (Rio Hondo Community College District): from 2020-12-16 (day)
--     Oscar Valladares (Rio Hondo Community College District): from 2018-12-01 (month)
--     Michelle Harvey (Antelope Valley Community College District): from 2020-12-01 (month)
--     Michael Rives (Antelope Valley Community College District): from 2020-12-01 (month)
--     Michael Adams (Antelope Valley Community College District): from 2018-12-01 (month)
--     Barbara Gaines (Antelope Valley Community College District): from 2018-12-01 (month)
--     Zoe Unno (Palos Verdes Library District): from 2020-12-01 (month)
--     Kingston Wong (Palos Verdes Library District): from 2013-12-01 (month)
--     Tammy Silver (Pasadena Area Community College District): from 2020-01-01 (year)
--     Edel Alonso (Santa Clarita Community College District): from 2016-12-07 (day)
--     Jane Diehl (Beach Cities Health District): from 2015-01-28 (day)
--     Vanessa Poster (Beach Cities Health District): from 1996-12-01 (month)
--     Noel Lee Chun (Beach Cities Health District): from 2006-12-01 (month)
--     Michelle Anne Bholat (Beach Cities Health District): from 2015-01-28 (day)
--     Martha B. Koo (Beach Cities Health District): from 2020-12-16 (day)
--     Nan H. Rich (Broward County): from 2016-11-22 (day)
--     Mark D. Bogen (Broward County): from 2015-01-01 (month)
--     Michael I. Udine (Broward County): from 2016-11-22 (day)
--     Lamar Fisher (Broward County): from 2018-11-27 (day)
--     Steven Anthony Geller (Broward County): from 2016-11-22 (day)
--     Hazelle Rogers (Broward County): from 2022-11-29 (day)
--     Brenda D. Forman (Broward County): from 2017-01-03 (day)
--     Martin "Marty" Kiar (Broward County): from 2017-01-03 (day)
--     Gregory Tony (Broward County): from 2019-01-11 (day)
--     Joe Scott (Broward County): from 2021-01-05 (day)
--     Steven Glassman (City of Fort Lauderdale): from 2018-03-20 (day)
--     Pamela Beasley-Pittman (City of Fort Lauderdale): from 2022-12-06 (day)
--     Dean Trantalis (City of Fort Lauderdale): from 2018-03-20 (day)
--     Arturo Chacon (Central Basin Municipal Water District): from 2007-01-01 (year)
--     Mark R. Paulson (San Gabriel Valley Municipal Water District): from 2002-12-01 (month)
--     Steven T. Placido (San Gabriel Valley Municipal Water District): from 2016-12-01 (month)
--     Mike Eng (San Gabriel Valley Municipal Water District): from 2023-01-01 (month)
--     Miles Prince (San Gabriel Valley Municipal Water District): from 2018-12-01 (month)
--     Anthony Fellow (Upper San Gabriel Valley Municipal Water District): from 1991-01-01 (year)
--     Charles Treviño (Upper San Gabriel Valley Municipal Water District): from 2008-12-01 (month)
--     Ed Chavez (Upper San Gabriel Valley Municipal Water District): from 2008-12-01 (month)
--     Katarina Garcia (Upper San Gabriel Valley Municipal Water District): from 2020-12-01 (month)
--     Jennifer Santana (Upper San Gabriel Valley Municipal Water District): from 2018-12-01 (month)
--     Joy Langford (Water Replenishment District of Southern California): from 2022-02-01 (month)
--     Robert Katherman (Water Replenishment District of Southern California): from 2004-12-01 (month)
--     John D. S. Allen (Water Replenishment District of Southern California): from 2014-12-01 (month)
--     Sergio Calderon (Water Replenishment District of Southern California): from 2006-12-01 (month)
--     Vera Robles DeWitt (Water Replenishment District of Southern California): from 2018-08-01 (month)
--     Desi Alvarez (West Basin Municipal Water District): from 2020-12-04 (day)
--     Scott Houston (West Basin Municipal Water District): from 2014-12-01 (month)
--     Donald L. Dear (West Basin Municipal Water District): from 2000-01-01 (year)
--     Cesar J. Barajas (La Puente Valley County Water District): from 2018-12-01 (month)
--     David E. Argudo (La Puente Valley County Water District): from 2020-12-01 (month)
--     William R. Rojas (La Puente Valley County Water District): from 2009-08-01 (month)
--     Vanessa Hsu (Rowland Water District): from 2021-03-09 (day)
--     Robert W. Lewis (Rowland Water District): from 1993-12-01 (month)
--     Szu Pei Lu-Yang (Rowland Water District): from 2006-01-01 (year)
--     Carlos Goytia (Three Valleys Municipal Water District): from 2010-12-01 (month)
--     David De Jesus (Three Valleys Municipal Water District): from 1997-01-01 (year)
--     Bob Kuhn (Three Valleys Municipal Water District): from 1997-01-01 (year)
--     Jody Roberto (Three Valleys Municipal Water District): from 2020-01-20 (day)
--     Mike Ti (Three Valleys Municipal Water District): from 2020-12-01 (month)
--     Javier E. Vargas (Valley County Water District): from 2019-01-28 (day)
--     Jazmin Leos (Valley County Water District): from 2018-12-01 (month)
--     Ralph Galvan (Valley County Water District): from 2020-12-01 (month)
--     Jerry Tang (Walnut Valley Water District): from 2019-02-15 (day)
--     Theresa Lee (Walnut Valley Water District): from 2016-01-19 (day)
--     Henry Woo (Walnut Valley Water District): from 2023-02-13 (day)
--     Steven Hofbauer (Antelope Valley Healthcare District): from 2022-12-01 (month)
--     Kristina Hong (Antelope Valley Healthcare District): from 2016-12-01 (month)
--     Don Parazo (Antelope Valley Healthcare District): from 2002-01-01 (year)
--     Abdallah Farrukh (Antelope Valley Healthcare District): from 2000-01-01 (year)
--     George M. Lane (Antelope Valley-East Kern Water Agency): from 2021-02-09 (day)
--     Robert A. Parris (Antelope Valley-East Kern Water Agency): from 2014-03-01 (month)
--     Audrey T. Miller (Antelope Valley-East Kern Water Agency): from 2019-11-12 (day)
--     Gary Van Dam (Antelope Valley-East Kern Water Agency): from 2017-01-01 (month)
--     Scott Kellerman (Palmdale Water District): from 2022-04-11 (day)
--     Cynthia Sanchez (Palmdale Water District): from 2024-02-12 (day)
--     Kathy Mac Laren-Gomez (Palmdale Water District): from 2011-12-14 (day)
--     Gary R. Martin (Santa Clarita Valley Water Agency): from 2018-01-01 (day)
--     Bill Cooper (Santa Clarita Valley Water Agency): from 2018-01-01 (day)
--     Piotr Orzechowski (Santa Clarita Valley Water Agency): from 2021-01-01 (month)
--     Kenneth J. Petersen (Santa Clarita Valley Water Agency): from 2022-09-08 (day)
--     Maria Gutzeit (Santa Clarita Valley Water Agency): from 2022-05-01 (month)
--     Kathye Armitage (Santa Clarita Valley Water Agency): from 2021-01-01 (month)
--     Anthony Castaneda (Green Valley County Water District): from 2021-10-14 (day)
--     Allen G. Flick, Sr. (Quartz Hill Water District): from 2005-12-01 (month)
--     Lance Pierson (Quartz Hill Water District): from 2021-10-21 (day)
--     Dan Massari (Quartz Hill Water District): from 2023-07-20 (day)
--     Sheldon A. Carter (Quartz Hill Water District): from 2015-12-01 (month)
--     Rod Holtz (Quartz Hill Water District): from 2021-08-19 (day)
--     Brian Richmond (West Valley County Water District): from 2021-08-24 (day)
--     James D. Bodnar (Crescenta Valley Water District): from 2009-12-01 (month)
--     Jennifer T. Valdez (Crescenta Valley Water District): from 2024-01-09 (day)
--     Sharon S. Raghavachary (Crescenta Valley Water District): from 2019-06-04 (day)
--     Garry Bryant (Foothill Municipal Water District): from 2011-09-01 (month)
--     Ladrena Dansby (Foothill Municipal Water District): from 2005-01-01 (month)
--     John Feliton (Kinneloa Irrigation District): from 2024-04-23 (day)
--     Gordon Johnson (Kinneloa Irrigation District): from 2013-01-01 (year)
--     Timothy Eldridge (Kinneloa Irrigation District): from 2023-03-31 (day)
--     William Opel (Kinneloa Irrigation District): from 2023-12-19 (day)
--     Marv Collins (La Cañada Irrigation District): from 2019-06-11 (day)
--     Leonard E. Polan (Las Virgenes Municipal Water District): from 2012-12-01 (month)
--     Jay Lewitt (Las Virgenes Municipal Water District): from 2014-12-01 (month)
--     Mark Perumean (La Habra Heights County Water District): from 2009-12-01 (month)
--     Brad Cooke (La Habra Heights County Water District): from 1997-12-01 (month)
--     Karen Baroldi (La Habra Heights County Water District): from 2016-07-26 (day)
--     James Crabb (La Habra Heights County Water District): from 2019-12-19 (day)
--     Pam McVicar (La Habra Heights County Water District): from 2009-03-01 (month)
--     Dennis Azevedo (Orchard Dale Water District): from 2011-12-01 (month)
--     Joseph Velasco III (Orchard Dale Water District): from 2008-02-01 (month)
--     Yvette Stevenson-Rodriguez (Orchard Dale Water District): from 2007-12-01 (month)
--     Denise Dolor (Orchard Dale Water District): from 2018-01-01 (year)
--     Victor Caballero (Pico Water District): from 2009-12-01 (month)
--     David Raul Gonzales (Pico Water District): from 2011-12-01 (month)
--     Raymond M. Rodriguez (Pico Water District): from 2021-02-16 (day)
--     Pete Ramirez (Pico Water District): from 2020-12-01 (month)
--     Charles DeLaTorre (San Gabriel County Water District): from 2013-12-01 (month)
--     Domingo Sauceda (San Gabriel County Water District): from 2021-01-01 (year)
-- 4. 21 rows ADDED with NO start ('unknown'): these people served before the date we held, and no source gives their first day, so the profile
--    says nothing instead of a re-election date: Andres Ramos, Anthony J. Lima, John E. Bellah, David L. Muse, Russell Delgado, Guy Joe Randles, Jess W. Baker, Brett M. Valasek, Brian C. Skelton, Don R. Berry, Lisa Ballentine, Brenda L. Swanney-Caropino, Mirta Abel, Alan R. Hoffman, Richard H. Myers, Jr., Spencer Soohoo, Anthony D. Angelica, Charles Luas, Larry Taylor, Annette Sanchez, Harris Mataalii.
-- 5. Seats that changed. OLD VALUES: each term below had term_end NULL and how_ended NULL; both vacated offices had is_vacant false, vacant_since NULL.
--     Long Beach Community College District Trustee Area 2: Vivian Malauulu formally resigned Monday 2026-12-14 (lbpost.com, LBCC Board of Trustees vacancy: how to apply); vacant from 2026-12-15.
--     Long Beach City Council District 7: Roberto Uranga -> Vivian Malauulu, 2026-12-15.
--     Water Replenishment District Division 3: John D. S. Allen -> Al Austin, 2026-12-04; Austin won Division 3 on 2026-11-03 with 41.76% (results.lavote.gov/text-results/4348); legal term start, oath not read.
--     Las Virgenes Municipal Water District Division 1: Randy Levine died 2026-11-18 (lvmwd.gov, board agenda 2026-11-30); vacant from 2026-11-19.
--     Altadena Library District: the at-large seats ended when the last trustee areas took effect on 2026-12-04. Justin Mahramas's term closes 2026-12-03 and
--       his at-large office is detached: OLD offices.district_id 79281e04-c7bc-5442-9e67-b37090acdeb1, districts.num_officials 2 -> 1.
--       Ray Ruffin now holds Trustee Area 4, which has no boundary or office here yet, so he stays on his at-large row (follow-up).
-- Rule: at-large to a numbered seat, or a new seat number, is a new seat, dated from the change (as CC_0143, CA_0830, CA_0832).
-- Not established: see "not_established" in backend/data/office-since/2026-12-29-la-districts-broward-check.json.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0833: '; set term_start / start_precision back to the old values in ca_0833_starts; on terms 17ecc1d6-686b-4f84-ab4d-3d96cf8ccf37,
--   95b0a9bc-4490-4ab3-990a-e54bc30d2b32, f3e458ad-e39c-4378-b306-c48393c77a2e, 1443b62c-2087-45b5-a13e-650da1c92061 and 38d1c319-3e05-45e8-b992-d07e0dc14a6c set term_end and how_ended to NULL; set is_vacant false and vacant_since NULL on offices 8bec4ff4-9de9-540d-8378-038242b5d8fd and ab8f96ef-8d67-5e01-95fe-2f0abe2cd50e;
--   restore district_id and num_officials above; cut every source at ' | CA_0833' or ' | vacated: '.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Vivian Malauulu (Long Beach City Council District 7), Al Austin (Water Replenishment District Division 3)
-- =============================================================================

CREATE TEMP TABLE ca_0833_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0833_starts VALUES
  ('10995d9c-15d7-5148-97fb-20d7d8357edd', '6cbc0be6-ed86-514d-afd5-5147986f8561', 'd94f5b77-5313-4c01-9572-119b707f6a77', 'Kenneth Hooker', NULL, 'unknown', NULL, '2022-11-15', 'day', 'appointed', 'wvcwd.myruralwater.com/documents/1675/SPECIAL_MEETING_MINUTES_NOV_2022.pdf'),
  ('0fbc37c4-d8f7-5909-8b5c-1b0078ebd735', '5d84a2a5-755e-5848-8447-108eddf514fd', '81667fa2-0b83-42e9-aa52-d69bce83eead', 'Teresa Green', NULL, 'unknown', NULL, '2022-11-15', 'day', 'appointed', 'wvcwd.myruralwater.com/documents/1675/SPECIAL_MEETING_MINUTES_NOV_2022.pdf'),
  ('cd19082f-29d7-5727-ada8-eecad09407a7', '69d53405-665c-5df6-b245-2326089d5545', 'b8e73e63-b4fd-4a06-bbe4-d215940152d5', 'Ennette Morton', '2024-12-01', 'month', NULL, '2024-12-18', 'day', 'elected', 'lbcc.edu/press-release/uduak-joe-ntuk-and-dr-ennette-morton-lead-long-beach-community-college-district-and'),
  ('c37cb29c-a8be-5d92-a357-8d72ff3a4b16', '4d48ca48-8f2d-568e-9624-849daf5097f5', '5f5a1535-08bf-43ff-a50e-595be3c7218e', 'Anastasia Foster', '2024-12-01', 'month', NULL, '2024-12-12', 'day', 'elected', 'admin.smc.edu/administration/governance/board-of-trustees/documents/12-12-2024-Minutes.pdf; smc.edu/news/2025/2025-03-07-dr-luis-barrera-castanon-appointed-to-smc-board-of-trustees.php'),
  ('7e3c495c-e89f-5fab-be93-8168a52d402a', '7f4aa6e9-cf11-59bd-b40d-9a3d8a6f4e3c', '5806406f-141b-4859-9997-e9f60ebb8fa6', 'Tom Peters', '2022-12-01', 'month', '2026-12-10', '2022-12-05', 'day', 'elected', 'smdp.com/2022/12/26/smc/; smc.edu/directory/peters-tom.php'),
  ('d7ab6c13-4265-53a8-b486-658415e599d6', 'c60accf8-bcd8-5fbd-942f-a38f42f593e8', 'c1b2f73b-df34-4832-a886-0918c5df1370', 'Mariana Rios', '2024-12-01', 'month', NULL, '2024-12-11', 'day', 'elected', 'cerritos.edu/about/board/bios/Mariana-Rios.htm; talonmarks.com/news/2024/12/19/bridging-leadership-board-of-trustees-installed-and-called-to-address-students-concerns'),
  ('33c0dac8-3925-5a34-ab32-6750ece8d9aa', '5334c4a6-630a-55fc-a79b-5ef43704ab67', 'c236505a-f0b9-4981-b569-bf2be54c4d9b', 'Yarisma Rocha', '2024-12-01', 'month', NULL, '2024-12-13', 'day', 'elected', 'riohondo.edu/press-releases/rio-hondo-college-board-welcomes-new-trustee-re-elected-member-during-annual-organization/; riohondo.edu/administration/board-of-trustees/yarisma-rocha/'),
  ('11677ccd-1862-5da9-81e4-c0fb1f18fc14', '975fd2cc-41ba-515c-999a-9d7bb4653171', 'ebf76c99-4396-421f-b337-6935aed3fbdb', 'James Aragon', '2024-01-01', 'year', NULL, '2024-04-01', 'month', 'elected', 'pasadenanow.com/main/?p=543731; pasadena.edu/about/board-of-trustees/members/index.php'),
  ('895a4c49-0f83-529d-8488-94ef189a971a', '8be2d3dc-0ca5-508d-a147-c456027514c5', '303c21ed-3af6-4b9f-bee3-0c63dff4f3b7', 'Steve Gibson', '2022-07-01', 'month', '2026-12-10', '2022-07-13', 'day', 'elected', 'pasadenanow.com/main/pasadena-city-college-board-of-trustees-swear-in-one-returning-and-three-first-time-members; pasadena.edu/about/board-of-trustees/members/index.php'),
  ('9dbda3e2-ebde-50d3-93da-c5eb884fc897', '85bc5bfd-edfa-5279-ba0d-897c2c7e3709', '7ee63fa3-a9ba-4652-ac7a-62d18e06fa05', 'Kristine Kwong', '2022-01-01', 'year', '2026-12-10', '2022-07-13', 'day', 'elected', 'pasadenanow.com/main/pasadena-city-college-board-of-trustees-swear-in-one-returning-and-three-first-time-members'),
  ('a635398f-fdb2-5dfd-9b3b-b9fff94cf629', 'a6a522b0-0359-41c1-ab3c-4f26de06bed0', '6aaac8ac-ca35-4244-b539-6d972a60582c', 'Ryan Liu', '2024-01-01', 'year', NULL, '2024-04-01', 'month', 'elected', 'pasadenanow.com/main/?p=543731; pasadenanow.com/main/?p=543741'),
  ('b1ca1bdb-856a-56aa-a519-68a89621038b', '0b39b088-f4f2-587e-92f5-c942387bd9ce', '176dda52-c3b8-456c-a523-587c3975f3d0', 'Alton Wang', '2022-01-01', 'year', '2026-12-10', '2022-07-13', 'day', 'elected', 'pasadenanow.com/main/pasadena-city-college-board-of-trustees-swear-in-one-returning-and-three-first-time-members; pasadena.edu/about/board-of-trustees/members/index.php'),
  ('2b54cfda-e331-50ef-86c9-8cf7b7b2e6c5', 'f5304380-74b8-4348-91bc-33071425578f', 'd1779b16-79af-490c-b17e-a9ed1c2fa2e8', 'Darlene Trevino', '2024-12-01', 'month', '2026-12-10', '2024-12-18', 'day', 'elected', 'canyons.edu/administration/pio/newsroom/2024-12-19-bot.php; canyons.edu/administration/board/history.php'),
  ('72c21227-0fa1-5a0c-b181-c27c05c0f067', 'c6611aa8-44df-49b8-8e47-59191979597e', '3f5673e3-5dcb-45f8-94b9-f3792da665ad', 'Fred Arnold', '2024-12-01', 'month', NULL, '2024-12-18', 'day', 'elected', 'canyons.edu/administration/pio/newsroom/2024-12-19-bot.php; canyons.edu/administration/board/history.php'),
  ('fde26854-1d17-5dbc-8347-b68de9248ed9', '36a982d9-8c67-4c49-92cf-1f90a2b50e9f', '307ec8c4-e09d-4c2b-ac25-ddcf5fc0fe4b', 'Sharlene Johnson', '2024-12-01', 'month', NULL, '2024-12-18', 'day', 'elected', 'canyons.edu/administration/pio/newsroom/2024-12-19-bot.php; canyons.edu/administration/board/history.php'),
  ('b8a088c9-6bd4-42ee-b277-0fcd42a2fb3e', '2d001a31-80fe-4f10-889b-cd7712dbd183', 'f26d60d8-51b8-44ed-85f1-0322320c0f46', 'Robert McKinzie', '2022-11-22', 'day', '2026-11-16', '2022-11-29', 'day', 'elected', 'wlrn.org/local-news/2022-11-29/broward-county-swears-in-two-new-commissioners-along-with-new-mayor-vice-mayor; wsvn.com/news/local/broward/broward-county-officials-set-to-be-sworn-in/'),
  ('049444b1-e802-4412-bb52-6ae71902c169', '337e1dc2-83e6-4f3e-82b6-0d94fbc45f33', '8528723b-b309-4b28-b8a3-0e82de7e70aa', 'Heather Moraitis', '2026-12-01', 'day', '2028-12-05', '2026-11-17', 'day', 'elected', 'finchannel.com/city-of-fort-lauderdale-updates-from-the-november-17-commission-meetings/142191/americas/america/florida-; yahoo.com/news/politics/articles/fort-lauderdale-voters-choose-moraitis-020700144.html'),
  ('d5fdcc9c-faec-5b42-abd3-5026cb477f28', '873a1029-cde2-5c69-bad4-bf3f503c2cd4', '87e48d8f-f748-41a7-8129-7f208af5b4ef', 'Drew Mercy', '2022-12-01', 'month', NULL, '2023-06-01', 'month', 'appointed', 'avek.org/files/92077e09d/25.01.15+AVEK+Press+Release+Oath+and+Officers+POSTED.pdf; avek.org/files/84e708d0c/23.05.03+AVEK+Seeks+New+Director+for+Board+Division+1+Vacancy+Press+Release+May+2023-FINAL+POST'),
  ('1e8e4e20-6165-59e0-b7a8-c1e87df54d49', 'c48cdfa1-bd1a-594b-b63c-71683b6cd358', 'f10d2f37-86cc-4205-a34a-eddaed6b5076', 'Jay Tremblay', '2025-01-01', 'year', NULL, '2025-05-01', 'day', 'appointed', 'avek.org/files/d95b903fb/25.05.06+Board+Agenda+SP+POSTED.pdf; avek.org/files/948441212/25.05.01+Board+Agenda+SP+POSTED.pdf'),
  ('f865d391-a85e-5084-92e6-4a1e27b22e34', 'efb90f4c-7ec5-51e5-8531-3f71e42d3adc', '5a119325-7474-4dee-94b5-0267486063b5', 'Debbie Dino', '2025-08-01', 'month', NULL, '2025-09-08', 'day', 'appointed', 'palmdalewater.org/wp-content/uploads/2025/09/MinutesSpecial9-8-25.pdf; palmdalewater.org/wp-content/uploads/2025/09/PWD_Press_Release_DDino_2025-1.pdf'),
  ('aac0fca2-e2b6-5b90-b391-ac65c2b31d7d', '1e4e6adb-0545-5be3-b04b-43d2848d9c48', '60c27a17-fa59-4a2c-b876-6dd832008615', 'Dan Masnada', '2025-01-01', 'month', NULL, '2025-01-07', 'day', 'elected', 'yourscvwater.com/sites/default/files/2025-01/SCV-Water-Board%20Approved-Meeting-Minutes-January-7,-2025.pdf; yourscvwater.com/governance/board-directors'),
  ('ba91c6ad-f1d6-548b-997e-39ab8100e813', '881d5e85-2e33-4297-b12e-23c667d61781', '9665ceaa-d851-44d0-807f-5a5d6952c57c', 'Ken Cooper', '2025-01-01', 'month', NULL, '2025-01-07', 'day', 'elected', 'yourscvwater.com/sites/default/files/2025-01/SCV-Water-Board%20Approved-Meeting-Minutes-January-7,-2025.pdf; yourscvwater.com/governance/board-directors'),
  ('efd7e172-33bd-553b-ac98-cd781b8fe0a1', '00bf3bf0-55e7-5be2-aa37-4fafcd544621', '16f6e559-086b-4b23-b8e4-11fe810f3d46', 'Dirk S. Marks', '2023-01-01', 'month', NULL, '2023-01-03', 'day', 'elected', 'yourscvwater.com/sites/default/files/SCVWA/board-meetings/2022/SCV-Water-Board-Approved-Meeting-Minutes-January-3-2023-1; yourscvwater.com/governance/board-directors'),
  ('aa2ebeff-ab67-541e-b87c-e690a35779ca', '12894e69-f0c9-5b18-b0bc-199a739de65d', 'e7829cfe-9a9b-4965-8d97-871e9a5b3729', 'Martha McFauls', '2024-12-01', 'month', NULL, '2024-12-06', 'day', 'elected', 'wrightwoodcsd.org/s/2024_12_06-Special-Board-Meeting-Minutes.pdf; wrightwoodcsd.org/our-team'),
  ('85cfcc23-479a-59c8-af3b-026fbd20ae87', 'fa58cd37-515d-5790-a5a7-31b311e491e4', '70fc7283-bef5-4329-a0f3-bf65bef1b442', 'Rick J. Christensen', '2024-12-01', 'month', NULL, '2024-12-06', 'day', 'elected', 'wrightwoodcsd.org/s/2024_12_06-Special-Board-Meeting-Minutes.pdf; wrightwoodcsd.org/our-team'),
  ('e45f0e89-6bc5-5416-84b7-92f78ce3cd99', 'eba3e605-1284-58a0-b082-72ffccb63778', '9c97bb04-905e-46a9-ba4c-67f348166764', 'Jeffery W. Johnson', '2022-12-01', 'month', '2026-12-03', '2022-12-13', 'day', 'elected', 'cvwd.ccsdesigns.com/wp-content/uploads/files/agendas_packets/2023/01102023%20Packet.v2.pdf'),
  ('7d5d8326-6dfa-54ec-aae4-023a985c3560', '6d28a55c-00f1-50e2-b611-5ec83136b0e3', '22563cfb-3837-4978-a652-ddbc746d107f', 'John Vrsalovich', '2023-07-01', 'month', '2026-12-03', '2023-07-24', 'day', 'appointed', 'fmwd.com/uploads/files/Board-Packets/August%202023%20Board%20Packetv2.pdf; fmwd.com/board-members'),
  ('d8dc240e-a77a-56df-95e2-f0bdec39c312', '5adf725e-31aa-5339-9b75-c98007aaf748', '6e978596-cc64-4d3a-8a24-3fbdd99690f8', 'David Angelo', '2022-12-01', 'month', NULL, '2022-12-07', 'day', 'elected', 'picowaterdistrict.net/wp-content/uploads/2022/12/Minutes-Approved-12.07.2022.pdf; picowaterdistrict.net/wp-content/uploads/2022/10/Minutes-Approved-10.05.2022.pdf');

CREATE TEMP TABLE ca_0833_early (office_id uuid, politician_id uuid, term_id uuid, full_name text, cur_start date, cur_precision text, cur_end date,
  first_start date, first_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0833_early VALUES
  ('7a7ae303-f6d2-508a-8494-dfb30ca072f6', '4a59efd4-1e3e-507e-842c-653684b281e3', 'cde86a48-2b9a-4ff6-907a-00d8b541669c', 'Sonia Lopez', '2024-12-01', 'month', NULL, '2013-12-17', 'day', 'elected', 'ourweekly.com/2013/11/07/college-board-veteran-defeated/; compton.edu/district/board-of-trustees/docs/agendas/2013/Compton%20District%20Board%20Agenda%2012.17.2013%20a.pdf'),
  ('31351aa3-5e7b-5228-808c-cbe3878c8f42', '5df0ea63-3cbb-5c15-8b47-6496ac751eab', '99b8e11d-be2b-4984-99f9-377eb2b66859', 'Juanita Doplemore', '2022-12-01', 'month', '2026-12-10', '2021-12-01', 'month', 'appointed', 'compton.edu/district/board-of-trustees/index.aspx; compton.edu/district/board-of-trustees/docs/resolutions/CCCD-Resolution_12-14-2021A.pdf'),
  ('99ef58ea-5db2-5fa4-84ea-8933b41ba0ea', '6b20c5ef-5566-4e8c-8180-1612af46852a', 'b4366e89-4e55-4891-bdf0-815e7a0e4d19', 'Brett Roberts', '2024-12-01', 'month', NULL, '2023-05-12', 'day', 'appointed', 'elcamino.edu/leadership/trustees/index.php; elcamino.edu/news/three-el-camino-college-trustees-take-oath-of-office-board-conducts-annual-reorganization-meeting.php'),
  ('070f2183-8233-577a-8891-f1ea5022b07f', '6e164a30-75f2-59bb-87cd-8cd8ccd9d4cb', 'e2279571-8ba8-4eee-8d44-36256f3cd61c', 'Nilo Vega Michelin', '2022-12-01', 'month', '2026-12-10', '2018-12-17', 'day', 'elected', 'elcamino.edu/presnews/121018/reorganizationmeeting.html; content.lavote.gov/docs/rrcc/documents/canceled-elections-november-2026-tentative.pdf'),
  ('12fcb4d6-d3b7-5855-aa84-4a2000ce5999', '494aed48-8f09-5118-923a-f72274a583fe', 'a92c42cf-0c37-4b1f-b883-c27656de6b93', 'Trisha Murakawa', '2024-12-01', 'month', NULL, '2020-12-21', 'day', 'elected', 'eccunion.com/news/2020/11/04/board-of-trustees-race-nears-end-winners-in-sight/; elcamino.edu/news/three-el-camino-college-trustees-take-oath-of-office-board-conducts-annual-reorganization-meeting.php'),
  ('238b3058-9118-5cbf-ad11-8e7e1a65efd7', '95795a21-dbca-53d0-8e64-f0be2c2b2e8f', '39c4642c-8b13-4907-9875-0b94580ff921', 'Katherine Steinbroner Maschler', '2024-12-01', 'month', NULL, '2020-12-21', 'day', 'elected', 'eccunion.com/news/2020/11/04/board-of-trustees-race-nears-end-winners-in-sight/; elcamino.edu/news/three-el-camino-college-trustees-take-oath-of-office-board-conducts-annual-reorganization-meeting.php'),
  ('500de311-8d8a-5cb6-b832-1536cc0cc397', '0272f4a5-c7c4-5d92-88ab-8605e0bf7278', '2e922c38-a70b-4383-89d8-0aef5486ec1c', 'Uduak-Joe Ntuk', '2022-12-01', 'month', '2026-12-10', '2018-07-24', 'day', 'elected', 'beachcomber.news/content/lbcc-trustees-sworn; lbcc.edu/news-release/lbcc-trustees-take-oath-office'),
  ('8bec4ff4-9de9-540d-8378-038242b5d8fd', '661de009-8046-4beb-ba70-420a862e78e8', '17ecc1d6-686b-4f84-ab4d-3d96cf8ccf37', 'Vivian Malauulu', '2024-12-01', 'month', NULL, '2016-07-18', 'day', 'elected', 'lbpost.com/news/politics/doug-otto-vivian-malauulu-comfortably-take-lbccd-trustee-seats; lbpost.com/news/education/lbcc-board-of-trustees-vacancy-application-how-to-apply'),
  ('d7208e52-1040-5910-9581-fda775102e72', '52c4fafe-3d3b-5e04-9c49-5ed9c2d33433', '0faccd46-e496-4f7f-b46d-cf8f160c273c', 'Sunny Zia', '2022-12-01', 'month', '2026-12-10', '2014-07-01', 'month', 'elected', 'lbpost.com/news/education/election-2014-long-beach-s-educational-leadership-welcomes-three-new-faces-two-incumbents; lbcc.edu/board-trustees'),
  ('257c9462-8d1d-5168-aba0-9508dc3da238', '9234e0a1-4a7e-4922-b43d-6cb31e7d58d4', 'cc3921bb-68f6-4cac-a34f-b96547a8a56e', 'Andra Hoffman', '2024-12-01', 'month', NULL, '2015-07-08', 'day', 'elected', 'laccd.edu/sites/laccd.edu/files/2022-08/20150708-Board-Minutes.pdf'),
  ('b688c906-9598-5d60-aced-f341d6b80cd7', '6f2748c9-a88d-5fe9-b1b9-39bafe5bb777', '5f77fcde-05be-4b6b-bf05-8d491ad60e42', 'Steven F. Veres', '2022-12-01', 'month', '2026-12-10', '2017-07-12', 'day', 'elected', 'laccd.edu/sites/laccd.edu/files/2022-08/20170712%20Board%20minutes.pdf; laccd.edu/board/steve-veres'),
  ('4bb792f3-93f3-50c0-a8c9-e299a64c40da', 'dc464ba5-d6f4-4380-88d4-615e708dab26', '87eec085-c3b6-410b-add4-0947b547d118', 'David Vela', '2024-12-01', 'month', NULL, '2018-06-08', 'day', 'appointed', 'laweekly.com/no-african-americans-on-los-angeles-community-college-board-after-vote/; laccd.edu/sites/laccd.edu/files/2022-08/20180808%20minutes.pdf'),
  ('439bafb1-ac47-5df9-9496-393391f76769', 'b133671a-6470-4c0f-9883-9e9485476afc', '89344a31-d106-4aa0-9cc7-e9495fd84624', 'Nichelle M. Henderson', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4193; thevalleystarnews.com/post/four-laccd-seats-up-for-election'),
  ('11a53715-f8f2-5eb8-bb77-a8ecebc8ede9', 'ed690014-1f55-4620-98d2-76b54ec16ac1', 'c7952014-b07f-4e31-9b13-aa9d6ef57c70', 'Kelsey Iino', '2024-12-01', 'month', NULL, '2022-04-13', 'day', 'appointed', 'rafu.com/2022/04/laccd-board-appoints-iino-to-fill-vacancy/; laccd.edu/board/dr-kelsey-iino'),
  ('ceca7dc7-e2fe-5eb5-ac61-fe79f6e0d5a4', 'aa47ae4b-bbc4-5263-955c-726432286510', '58df8a2f-7992-45bd-bebb-91d2a2b61a44', 'Margaret Quiñones-Perez', '2024-12-01', 'month', NULL, '2000-12-01', 'month', 'elected', 'smc.edu/directory/quinones-perez-margaret.php; admin.smc.edu/administration/governance/board-of-trustees/documents/Nov_13_2000_Minutes.pdf'),
  ('b9ff2b66-6bd7-561d-bce6-c2f1011b7fbc', '72c8ea7b-2719-5b99-a734-e27a2ff519da', '2acd6846-dcc8-438a-b927-fbbbfa7ad55d', 'Sion Roy', '2022-12-01', 'month', '2026-12-10', '2018-12-11', 'day', 'elected', 'smdp.com/new-smc-board-member-to-leverage-healthcare-knowledge-for-student-careers/; smc.edu/directory/roy-sion.php'),
  ('0d4e16a1-0dbd-5ae9-8cc9-0592faceca10', '64ba15b8-bd8c-5c64-af5f-69a9046bcf98', '6a30ab16-587c-4dae-b1f0-66a6c2606aff', 'Rob Rader', '2024-12-01', 'month', NULL, '2004-12-07', 'day', 'elected', 'smdp.com/changing-of-the-guard-20041208/; smc.edu/directory/rader-rob.php'),
  ('840768e5-d0c2-55e8-86f0-5422eda08d74', 'c319044d-eef8-4e75-9ef1-d6adfb2a6f3c', 'c8837e0d-3526-4d50-a884-541034d595a5', 'Mariana Pacheco', '2024-12-01', 'month', NULL, '2020-12-16', 'day', 'elected', 'thedowneypatriot.com/articles/pacheco-sworn-in-as-cerritos-college-board-member; cerritos.edu/about/board/bios/Area1.htm'),
  ('fdadbc1c-a55c-572d-a5f0-3b0b9a00fe0b', 'a8d55cc2-20fd-42c5-82ad-221574a51784', 'ca0c5664-7476-4a75-9eb5-a2144c81e0b6', 'Dawn Green', '2024-12-01', 'month', NULL, '2022-11-16', 'day', 'appointed', 'cerritos.edu/connections-2022/11/11.21/Green.htm; cerritos.edu/newsroom/releases/2022/10/Board-Appointment.htm'),
  ('dab84bcd-e43c-558d-b8cf-647ce1a6d57c', '89a47fbf-d9ab-5620-be88-2cc09920ac4e', 'aeb7c6ed-f65b-4c09-9aca-d96ad050f838', 'James Cody Birkey', '2022-12-01', 'month', '2026-12-10', '2017-06-21', 'day', 'appointed', 'cerritos.edu/about/board/_includes/docs/Minutes/062117%20Minutes.pdf; cerritos.edu/about/board/bios/Area3.htm'),
  ('64ed20c6-1647-5c0b-89e7-96a61cbc2119', '5c2847a8-aace-5c87-8059-f6046573e2aa', 'c6bb2bbb-8d57-478b-99b3-1c14d932ea2e', 'Shin Liu', '2022-12-01', 'month', '2026-12-10', '2014-12-10', 'day', 'elected', 'cerritos.edu/about/board/_includes/docs/Minutes/2014-December (board minutes 2014-12-10); cerritos.edu/about/board/bios/dr.-shin-liu.htm'),
  ('903633c7-1476-5138-9d50-48df98433d0f', '0c91d5a8-53bf-53a7-a18a-9892f73c3b19', '9fd05e31-0cc7-43c8-bc32-ac9104341942', 'Sandra Salazar', '2024-12-01', 'month', NULL, '2012-12-12', 'day', 'elected', 'cerritos.edu/about/board/bios/dr.-sandra-salazar.htm; cerritos.edu/about/board/_includes/docs/Minutes/2012-July-December.pdf'),
  ('2df051b6-9896-5b40-bd30-b37e66c5e74e', '48d4f532-32e4-5942-9479-e5d596715a3d', '1cef5c83-d930-4c3f-8c70-4f600e7960c5', 'Zurich Lewis', '2022-12-01', 'month', '2026-12-10', '2014-12-10', 'day', 'elected', 'cerritos.edu/about/board/_includes/docs/Minutes/2014-July-December.pdf; cerritos.edu/about/board/bios/zurich-lewis.htm'),
  ('a6c5d610-57d1-5203-b87b-9ef892d4a425', 'f2d03af4-a387-59cb-8186-54f6f515bb3f', '67740ca5-0154-4174-8680-0cf22f4382e3', 'Anthony W. Contreras', '2022-12-01', 'month', '2026-12-10', '2020-10-06', 'day', 'appointed', 'patch.com/california/glendora/dr-anthony-contreras-appointed-area-1-trustee-citrus-college; ccclarion.com/2020/10/07/citrus-college-board-of-trustees-appoints-provisional-area-1-trustee'),
  ('66b89d57-8110-5192-955f-f57c336676af', '9a8b56b8-9eed-5933-82ba-ea503f23aeb9', '9bde2f11-a388-4ab7-aa8f-22e524667294', 'Laura J. Bollinger', '2024-12-01', 'month', NULL, '2020-12-15', 'day', 'elected', 'patch.com/california/glendora/citrus-college-welcomes-two-new-trustees-one-returning-trustee; citruscollege.edu/admin/bot/profile-lbollinger.html'),
  ('5252c4de-e6aa-591e-8e0c-40351bdd8b76', '4489bf61-5134-5742-9037-47240d626353', '47e51bc6-9f09-40bc-bd11-e868ea20d1d4', 'Cheryl Alexander', '2022-12-01', 'month', '2026-12-10', '2021-12-14', 'day', 'appointed', 'ccclarion.com/2022/03/16/cheryl-alexander-introduced-as-new-board-of-trustees-member; citruscollege.edu/admin/bot/profile-calexander.html'),
  ('db302d05-8781-51e8-84de-5dd7620f40bc', '5317ca81-c8df-4e6f-92d0-30a101675af5', 'd7a71dc1-44be-4f2e-a098-4a349499bc9a', 'Peter Hidalgo', '2024-12-01', 'month', NULL, '2020-12-16', 'day', 'elected', 'mtsac.edu/newsroom/announcements/posts/board_briefs_12-16-20-1.html; mtsac.edu/governance/trustees/members/peter-hidalgo.html'),
  ('597203e4-33e3-58d5-b94d-3663390a7248', '3f1d7029-4a4f-500a-8433-0d9d6266e979', '6033e118-23fa-4cc2-b2dc-5659325edeb4', 'Gary Chow', '2022-12-01', 'month', '2026-12-10', '2018-06-13', 'day', 'appointed', 'mtsac.edu/governance/trustees/members/chow.html; mtsac.edu/newsroom/announcements/posts/board_briefs_12-16-20-1.html'),
  ('fe7bf271-5aee-5049-9885-b984d2982d84', '91cfb6cb-15c3-565f-820f-7eebf96cb804', 'd9bc9d97-c9b7-49ed-9e4d-4a4e39bd185b', 'Laura Santos', '2022-12-01', 'month', '2026-12-10', '2013-12-11', 'day', 'elected', 'mtsac.edu/governance/trustees/meetings/2013/2013-12-11_minutes.pdf; mtsac.edu/governance/trustees/members/santos.html'),
  ('667776f8-1054-5307-a56b-35ad6990ad93', '5b4fcd90-0656-54d5-b248-d564bd8d9871', '765f4144-74fe-4adb-a15c-7a76d338ce06', 'Robert F. Hidalgo', '2022-12-01', 'month', '2026-12-10', '2013-12-11', 'day', 'elected', 'mtsac.edu/governance/trustees/meetings/2013/2013-12-11_minutes.pdf; mtsac.edu/governance/trustees/members/hidalgo.html'),
  ('c10849a4-cd8d-5f79-b238-4315aa82abd2', 'b29e94e7-883f-57fa-b3db-cdd12286ccfa', 'c3546910-9acc-45dc-8992-d6c38a8793df', 'Jay Chen', '2024-12-01', 'month', NULL, '2015-12-09', 'day', 'elected', 'mtsac.edu/governance/trustees/meetings/2015/2015-12-09_briefs.pdf; mtsac.edu/governance/trustees/members/chen-jay.html'),
  ('07f267b0-3568-5a85-ba9f-2b30a6091f61', 'f9695574-91b2-482f-823d-0ee090298ee2', 'ac2b6053-b920-46c2-9c82-1eeec48d53f8', 'Judy Chen Haggerty', '2022-12-01', 'month', '2026-12-10', '2013-12-11', 'day', 'elected', 'mtsac.edu/governance/trustees/meetings/2013/2013-11-20_agenda.pdf; mtsac.edu/governance/trustees/meetings/2013/2013-12-11_minutes.pdf'),
  ('f902034f-e9b3-5800-9195-404ba76df29f', '12c15d9a-ec39-5363-8265-68a686f40628', '2390a653-e296-49f5-9498-f0901eaebb1f', 'Manuel Baca', '2024-12-01', 'month', NULL, '2015-12-09', 'day', 'elected', 'mtsac.edu/governance/trustees/meetings/2015/2015-12-09_agenda.pdf; mtsac.edu/president/cabinet-notes/Candidates_Trustee_Areas%201-5-7%20081415.pdf'),
  ('d8904778-97f0-5ae3-bc45-16d5c1f07fd2', '4f4a8e02-5900-578a-bdef-5ffb21e41c4c', '45676d9c-3fc6-49a2-923d-d5a7e4ba653d', 'Anais Medina Diaz', '2022-12-01', 'month', '2026-12-10', '2021-03-24', 'day', 'elected', 'caschoolnews.net/?p=26513; riohondo.edu/administration/board-of-trustees/anais-medina-diaz/'),
  ('9075c6fb-c79a-591b-95ec-498bc26d0902', 'f3812d9a-97ff-5f7d-88ee-9cdc1438059b', '41759a4f-c97e-4ba8-82cd-35199d533635', 'Kristal Orozco', '2024-12-01', 'month', NULL, '2020-12-16', 'day', 'elected', 'caschoolnews.net/articles/rio-hondo-board-of-trustees-to-hold-annual-reorganization-meeting/; riohondo.edu/press-releases/rio-hondo-college-board-welcomes-new-trustee-re-elected-member-during-annual-organization/'),
  ('7e153d81-0c87-53bc-b9d1-b0f1a0c6ea4b', 'f572f398-7a2d-58ff-899c-eb32285cef83', 'a1cfc754-dd1c-4614-b6e0-3cec4741ec65', 'Oscar Valladares', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'loscerritosnews.net/2018/11/07/rio-hondo-college-community-re-elects-trustee-norma-edith-garcia-elects-whittier-resident; riohondo.edu/administration/board-of-trustees/oscar-valladares/'),
  ('9c307b4a-2275-5d2f-9632-edf7ec072957', '6543f07c-92ff-5162-b0db-b8e8b36dde25', 'd04034c3-1c41-4b55-b6c0-c5eee9243573', 'Michelle Harvey', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4193; avc.edu/board-trustees'),
  ('88b6f30e-e690-5401-bc64-1cb8e3c5aa2e', '3a48c895-ae89-5ea1-b99f-c5bb0793fc09', 'ccf81ee7-9525-45b2-9966-58a3ad396b15', 'Michael Rives', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4193; avc.edu/board-trustees'),
  ('adf99f92-b4f3-5b8f-96fe-db8a6571d9ab', 'e0045aef-b99b-5330-96fa-461e97f2e780', 'b8b52a3f-a1e2-4209-bafb-89a96b98b0ca', 'Michael Adams', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'lavote.gov/Apps/CandidateList/Index?id=3861; avc.edu/sites/default/files/accreditation/Boardminutes122014.pdf'),
  ('2bbf37eb-9bfe-5c1f-a8f3-1eb8b33366a2', '0151b76c-4c08-56ad-a3f3-75b96a237afc', '70491d62-06d4-4f7a-a6af-bdd487180882', 'Barbara Gaines', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'lavote.gov/Apps/CandidateList/Index?id=3861; avc.edu/sites/default/files/accreditation/Boardminutes122014.pdf'),
  ('97c6e573-e48f-5e9b-9da2-06d67ef6f74a', '309619a8-d4db-54ce-bd7c-7460fb3190a9', '174480e2-e89c-470d-9763-8b4d8b10f245', 'Zoe Unno', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4193; lavote.gov/docs/rrcc/election-info/11032020_offices-to-be-filled.pdf?v=10'),
  ('5b50ce24-88d6-5243-a79c-b6b8753b1543', '0a264306-d97a-5973-8a11-044375e1dda9', '6e1e2ae5-efea-4c84-b29c-d60580d66b45', 'Kingston Wong', '2024-12-01', 'month', NULL, '2013-12-01', 'month', 'elected', 'pvld.org/about/trustees/kingston-wong; patch.com/california/palosverdes/multiple-pv-elections-likely-to-be-canceled'),
  ('975bcf33-aa52-50e9-9b6c-a15996f0b5f9', 'f9e76524-1df0-47a6-9276-119b04ec3435', '2fa71504-5d23-4e2e-9229-ea84a5a6148b', 'Tammy Silver', '2024-01-01', 'year', NULL, '2020-01-01', 'year', 'elected', 'pasadena.edu/about/board-of-trustees/members/index.php; pasadenanow.com/main/?p=468724'),
  ('7ffdccf8-2511-5b73-9f6d-b2ea371b2571', '6f20d44c-5b15-48c4-9221-84acc37af65c', '5e42ef71-7663-4f8a-b037-b1cf27a512c2', 'Edel Alonso', '2024-12-01', 'month', NULL, '2016-12-07', 'day', 'elected', 'signalscv.com/2016/12/alonso-sworn-coc-post-zimmer-appointed-president-governing-board; canyons.edu/administration/board/profiles.php'),
  ('9d0d0f5a-16a9-5268-b099-77298d0521a4', '475d486e-63fd-5172-8bb0-cce8625f51d5', '094194bd-24b3-48d6-acc1-d92ca960b141', 'Jane Diehl', '2024-12-01', 'month', NULL, '2015-01-28', 'day', 'appointed', 'bchd.granicus.com/MinutesViewer.php?view_id=2&clip_id=139&doc_id=10859f03-4b52-11e9-aee3-0050569183fa; bchd.granicus.com/MinutesViewer.php?view_id=2&clip_id=266&doc_id=33f90cb6-5821-11e9-aee3-0050569183fa'),
  ('12bc90b7-44df-5d7d-8a21-e6b73d548b36', '26753ad5-3ea9-5638-8bea-2e9f2034e034', '9d2fca83-7183-47e3-8b1b-7d67640646d7', 'Vanessa Poster', '2024-12-01', 'month', NULL, '1996-12-01', 'month', 'elected', 'adventureplex.org/who-we-are/board-of-directors; easyreadernews.com/vote-2016-poster-gets-sixth-bchd-term/'),
  ('f47a45f1-1ba6-5b40-9a22-ca2dc3e0fbc4', '279ee1b6-ae58-5d95-8560-efccbc1de018', 'd2ace23f-adac-4baa-aba9-bf4ed60ceda0', 'Noel Lee Chun', '2022-12-01', 'month', NULL, '2006-12-01', 'month', 'elected', 'easyreadernews.com/incumbents-chun-and-bholat-challenged-by-mintz/; easyreadernews.com/incumbents-bholat-chun-challenger-martin-vie-for-two-bchd-board-seats/'),
  ('5993795f-77d8-5ff6-950e-c45a53d1b871', 'e5106904-3f0f-580f-a956-cdc78775c420', 'a05b2657-86ff-4aec-a857-476810173b12', 'Michelle Anne Bholat', '2022-12-01', 'month', NULL, '2015-01-28', 'day', 'elected', 'bchd.granicus.com/MinutesViewer.php?view_id=2&clip_id=139&doc_id=10859f03-4b52-11e9-aee3-0050569183fa; easyreadernews.com/incumbents-bholat-chun-challenger-martin-vie-for-two-bchd-board-seats/'),
  ('ae8c0e40-9cbe-5993-a930-7577622b5316', 'e0580215-c402-54c6-8f7e-147c51190d07', 'd4bd6e4c-9d2c-4b11-a515-578196828654', 'Martha B. Koo', '2024-12-01', 'month', NULL, '2020-12-16', 'day', 'elected', 'bchd.granicus.com/AgendaViewer.php?view_id=2&clip_id=460; easyreadernews.com/koo-joins-incumbents-poster-diehl-on-beach-cities-health-district-board/'),
  ('c6b824cc-9f03-4017-979e-acdc01b27723', 'b02212e5-8422-4552-9792-6871e7a6f4ff', 'a8d42397-ff66-47a0-9faf-f49c873ca63c', 'Nan H. Rich', '2024-11-19', 'day', '2028-11-21', '2016-11-22', 'day', 'elected', 'tamaractalk.com/broward-county-commissioners-sworn-into-office-three-cover-tamarac-18069; caribbeannationalweekly.com/posts/dale-holness-sworn-broward-commissioner-rep-alcee-l-hastings'),
  ('2f1374fc-4f74-44b7-b0a4-ea529a9996d8', 'f387d13a-edc8-453d-ba99-ce76665064a3', '9fe5d57b-39d4-4b70-92ab-a6af0c48563b', 'Mark D. Bogen', '2022-11-22', 'day', '2026-11-16', '2015-01-01', 'month', 'elected', 'broward.org/district2/About; ccfj.net/Elect14BogenWins.htm'),
  ('8bb720ff-736e-432b-b813-6b73e2f6e320', '0aeed34f-7976-4117-8c01-29e49a59c242', 'd6840245-845d-46ee-99c1-400ce248488b', 'Michael I. Udine', '2024-11-19', 'day', '2028-11-21', '2016-11-22', 'day', 'elected', 'caribbeannationalweekly.com/posts/dale-holness-sworn-broward-commissioner-rep-alcee-l-hastings; tamaractalk.com/broward-county-commissioners-sworn-into-office-three-cover-tamarac-18069'),
  ('5ffc1435-9286-4df0-bfb2-b10f92e85980', 'a19fcabe-e833-4ffe-88bd-0a6f5958dd87', '5eb5c206-2217-409c-8a96-1831a2336c66', 'Lamar Fisher', '2022-11-22', 'day', '2026-11-16', '2018-11-27', 'day', 'elected', 'wlrn.org/news/2018-11-27/mark-bogen-sworn-in-as-new-mayor-of-broward-county-promises-to-get-things-done; broward.org/district4/About'),
  ('e3bca2bb-5dbe-4c18-987a-a37d2c2ebf24', '1a2c2a88-a363-43fd-909c-3c03c646cc98', '2ab6e0db-c7c5-4165-b1fd-d5f3740da2bc', 'Steven Anthony Geller', '2024-11-19', 'day', '2028-11-21', '2016-11-22', 'day', 'elected', 'caribbeannationalweekly.com/posts/dale-holness-sworn-broward-commissioner-rep-alcee-l-hastings; broward.org/district5'),
  ('2d2584c1-04b2-460a-bcde-2dcb12448946', '40873136-95b9-4f50-b2ed-410eedd8fa98', 'b9792589-84c3-40f0-a7ee-dc9a0d6cb459', 'Hazelle Rogers', '2024-11-19', 'day', '2028-11-21', '2022-11-29', 'day', 'elected', 'wlrn.org/local-news/2022-11-29/broward-county-swears-in-two-new-commissioners-along-with-new-mayor-vice-mayor; wsvn.com/news/local/broward/broward-county-officials-set-to-be-sworn-in/'),
  ('6a22bcdb-a284-456e-bca2-9d54c2ac9405', 'f2f8816a-6d61-4aba-b4e0-64f8604ac921', 'c2d99346-26e0-4ca0-98a2-bc551fdf7b9d', 'Brenda D. Forman', '2025-01-07', 'day', '2029-01-02', '2017-01-03', 'day', 'elected', 'browardclerk.org/AboutUs/AboutTheOffice'),
  ('2827a796-2ae4-43df-b0d9-5784feebb4f4', 'bbc519f1-3ad8-4ed8-a7be-d9583bce92dc', '90328e6f-99f3-4ed3-800e-546fed35810d', 'Martin "Marty" Kiar', '2025-01-07', 'day', '2029-01-02', '2017-01-03', 'day', 'elected', 'galtmile.com/archive/pdfs/bcpanews0217.pdf; bcpa.net/Marty.asp'),
  ('d94480ec-9526-4d30-b5cc-97f75e4fbc75', '2ff00db1-25ad-49d8-b510-2cf3f12d4f89', '18032fba-da1b-4f33-958e-0fe91aa3026f', 'Gregory Tony', '2025-01-07', 'day', '2029-01-02', '2019-01-11', 'day', 'appointed', 'wusf.org/2019-01-11/scott-israel-out-as-broward-sheriff-replaced-by-former-coral-springs-police-sergeant; flgov.com/eog/news/press/2019/governor-ron-desantis-appoints-gregory-tony-sheriff-broward-county'),
  ('aa5291e9-641b-418d-a784-7ac31d9fa5c4', 'f6713c31-7134-4e60-9e0b-51f90bb2efac', 'c15eb935-864c-4c51-b37b-f8ea799c8130', 'Joe Scott', '2025-01-07', 'day', '2029-01-02', '2021-01-05', 'day', 'elected', 'browardvotes.gov/about-us/supervisor-elections; nbcmiami.com/news/local/broward-county-swears-in-new-state-attorney-elections-supervisor-on-tuesday/2355570/'),
  ('c8b42506-84cd-4138-827c-372c47deb143', '23e8a502-7f5a-413e-a761-1e1004a26731', 'fcba3b4e-fbd0-4beb-8617-a3099791f020', 'Steven Glassman', '2024-12-03', 'day', '2028-12-05', '2018-03-20', 'day', 'elected', 'wiod.iheart.com/content/2018-03-20-dean-trantalis-officially-sworn-in-as-fort-lauderdale-mayor; yahoo.com/news/fort-lauderdale-election-voters-keep-015900411.html'),
  ('741f520a-30c4-47e3-af10-b4597794e0db', 'fce8b426-a376-4f15-a856-b2f3c0fb1856', '1215d37a-e13f-491c-8f93-374a7cbb5963', 'Pamela Beasley-Pittman', '2024-12-03', 'day', '2028-12-05', '2022-12-06', 'day', 'elected', 'thewestsidegazette.com/advocacy-in-motion-commissioner-pamela-beasley-pittman/; wlrn.org/elections-coverage/2022-12-06/after-weeks-of-eligibility-questions-fort-lauderdales-city-commission-is-finally-'),
  ('76f609be-b0c0-43e6-aae0-73a1e9a52eac', 'cddc3d99-c6e5-40e6-b97d-159f7461d862', '1b378c8f-023e-4011-9917-ca3b48ccd594', 'Dean Trantalis', '2024-12-03', 'day', '2028-12-05', '2018-03-20', 'day', 'elected', 'wiod.iheart.com/content/2018-03-20-dean-trantalis-officially-sworn-in-as-fort-lauderdale-mayor; yahoo.com/news/fort-lauderdale-election-voters-keep-015900411.html'),
  ('ae04a901-31b5-5d1c-92b5-a2e200d58e1e', 'f0ae3ba4-dfd5-5008-8fa3-1ab573f772c5', '5896abf6-3482-40cd-9288-b573a62af8bd', 'Arturo Chacon', '2022-12-01', 'month', NULL, '2007-01-01', 'year', 'unknown', 'mwdh2o.com/press-releases/metropolitan-installs-new-board-chair-welcomes-three-new-directors; loscerritosnews.net/2018/08/11/central-basin-municipal-water-incumbent-arturo-art-chacon-will-seek-re-election-in-novemb'),
  ('7a6f25f9-228d-5e89-9ac4-ae5a55516bf8', 'ac928949-2fbd-5395-acf8-22cce4f0b8f2', '8a59976e-b991-4bb2-8266-af14da3dac49', 'Mark R. Paulson', '2022-12-01', 'month', NULL, '2002-12-01', 'month', 'elected', 'sgvmwd.gov/leadership/mark-r-paulson/; sgvmwd.gov/wp-content/uploads/2026/12/Agenda-Packet-12-14-26-1.pdf'),
  ('2b6e965f-66e4-5b63-b688-1476af4358c9', '9ecdd412-c187-5dbb-8bd8-a7648a42878f', '12c2c37a-2a22-462e-babb-3d6195069912', 'Steven T. Placido', '2024-12-01', 'month', NULL, '2016-12-01', 'month', 'elected', 'sgvmwd.gov/leadership/dr-steven-placido/; results.lavote.gov/text-results/3496'),
  ('f7b31dbf-beab-50c3-ae45-104bad2ddad8', 'c5a50b55-281f-5e6a-81aa-b0e44e2ff5d7', '548266f6-2066-478f-a46e-957add9762b9', 'Mike Eng', '2024-12-01', 'month', NULL, '2023-01-01', 'month', 'appointed', 'sgvmwd.gov/leadership/mike-eng/; sgvmwd.gov/wp-content/uploads/2026/08/Board-of-Directors-Meeting-Minutes-January-23-2023.pdf'),
  ('dcb9531e-0865-5bf8-a232-005aa116721c', 'b2343503-b83b-5e8d-aed2-06aac1b5212b', '9ad44c8c-fda0-4930-bc05-7b18efbb10d7', 'Miles Prince', '2022-12-01', 'month', NULL, '2018-12-01', 'month', 'elected', 'sgvmwd.gov/leadership/miles-prince/; sgvmwd.gov/wp-content/uploads/2026/12/Agenda-Packet-12-14-26-1.pdf'),
  ('4c5ca7f5-efb7-57f8-bd25-2f39823d446a', 'bef97572-173f-598c-9251-aba04aac8fb2', 'f8c328d0-a204-4843-b7ae-a2818a8f6e0b', 'Anthony Fellow', '2022-12-01', 'month', NULL, '1991-01-01', 'year', 'unknown', 'upperwater.org/dr-anthony-r-fellow-2/; upperwater.org/upper-water-directors-anthony-r-fellow-and-jennifer-santana-take-their-oath-of-office/'),
  ('b5439c9f-e27b-5d4f-b925-aa1a5dea1fed', '62cf3478-5acf-5458-aad9-7a272e576f04', '0005e3f2-a421-473a-b7cb-1949241ec506', 'Charles Treviño', '2024-12-01', 'month', NULL, '2008-12-01', 'month', 'elected', 'upperwater.org/charles-trevino-2/; results.lavote.gov/text-results/4324'),
  ('529ebe1f-db1d-529c-9b9f-c40e115e74fc', '39d48290-b92c-58f7-a501-073bc40aa998', 'df3526aa-9cbb-4dc6-905d-b9c1cd1edb81', 'Ed Chavez', '2024-12-01', 'month', NULL, '2008-12-01', 'month', 'elected', 'upperwater.org/ed-chavez-2/; results.lavote.gov/text-results/3496'),
  ('d021d454-0631-512b-a81b-29f249c8e50f', '383722b7-e4d3-5be5-95a6-15481f3e5b89', 'ec1be624-79c5-4af3-be5c-7689112ac764', 'Katarina Garcia', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'upperwater.org/katarina-garcia/; results.lavote.gov/text-results/4193'),
  ('554d19b4-adf7-5e42-8451-299691681752', 'e8c50c74-9c63-59e3-90cb-fc1489ae8826', '27eac975-e58f-4b75-8b45-3095e9e499dd', 'Jennifer Santana', '2022-12-01', 'month', NULL, '2018-12-01', 'month', 'elected', 'upperwater.org/jennifer-santana-2/; results.lavote.gov/text-results/3861'),
  ('aa138ab7-d30d-5bda-a4bf-57572f156728', 'e569ab1d-d9cf-5364-82c8-faaca133921e', 'fbdf6352-7dd8-4c6e-a150-69093ff105b0', 'Joy Langford', '2022-12-01', 'month', NULL, '2022-02-01', 'month', 'appointed', 'wrd.org/director-joy-langford; loscerritosnews.net/2023/01/12/three-water-replenishment-district-directors-sworn-into-office/'),
  ('7d81e7d2-1056-5693-b494-c503e27d0853', '829f140f-cc2d-54d4-9d8f-b50da3803f94', 'd40a7e81-46ee-43ac-9238-57fb89f4b50f', 'Robert Katherman', '2024-12-01', 'month', NULL, '2004-12-01', 'month', 'elected', 'wrd.org/director-robert-katherman; results.lavote.gov/text-results/4324'),
  ('c46b164a-bec5-559a-9afc-2b7aac446af3', '0b809e74-7df2-5c60-9cc0-abab36bfa37d', '1443b62c-2087-45b5-a13e-650da1c92061', 'John D. S. Allen', '2022-12-01', 'month', NULL, '2014-12-01', 'month', 'elected', 'wrd.org/director-john-d-s-allen; results.lavote.gov/text-results/4348'),
  ('4bacc432-dd72-577c-885a-61cacd9b48c9', '84767a7c-37b6-5968-ac3f-426a9d6f3568', '050e6805-5565-455c-8f0f-932410c7c406', 'Sergio Calderon', '2022-12-01', 'month', NULL, '2006-12-01', 'month', 'elected', 'wrd.org/director-sergio-calderon; prnewswire.com/news-releases/wrd-board-of-directors-sworn-into-office-for-new-four-year-term-114379034.html'),
  ('c785ecff-6fc1-5ec4-83da-77c27ce75066', '91684327-a5a5-5e79-85b6-6ac07d110578', '4ee5a0b7-5582-41d1-8215-f1996aa1e457', 'Vera Robles DeWitt', '2024-12-01', 'month', NULL, '2018-08-01', 'month', 'appointed', 'loscerritosnews.net/2018/08/27/wrd-board-of-directors-appoints-vera-robles-dewitt-to-fill-board-vacancy; wrd.org/director-vera-robles-dewitt'),
  ('68a9b4b0-1564-5405-a110-3b7075300b2e', 'f75ffcce-70a8-5f01-b3e0-f8a48e6e36fe', 'bb2f2f16-4554-43d7-92a0-7af0c239047e', 'Desi Alvarez', '2024-12-01', 'month', NULL, '2020-12-04', 'day', 'elected', 'patch.com/california/manhattanbeach/manhattan-beachs-desi-alvarez-sworn-west-basin-water; results.lavote.gov/text-results/4193'),
  ('3aa0e81e-0358-5da1-98ec-174c0ecaa7ca', '8af59b1a-fbfb-411f-bd8b-5c8ffca3a619', '8f127d84-391d-498c-85b3-c557b167c1b5', 'Scott Houston', '2022-12-01', 'month', NULL, '2014-12-01', 'month', 'elected', 'results.lavote.gov/text-results/905; culvercitycrossroads.com/2026/12/22/west-basins-houston-elected-to-metro-water-district/'),
  ('7a4da545-d851-563b-8041-dcc0482076de', '7535e059-b39e-5b84-acc1-18d7325e68b5', '99d5cd79-82ca-49c8-a1c8-ed6e9c1c15f0', 'Donald L. Dear', '2024-12-01', 'month', NULL, '2000-01-01', 'year', 'elected', 'culvercityobserver.com/story/2026/02/26/news/west-basin-announces-director-donald-dear-to-serve-as-division-president/15'),
  ('cb80e8ac-88b7-5a9c-9d5e-53218aef06ce', '6e738bc6-1f71-545e-8165-382c62744fbd', 'f114ed14-55c5-4842-b8b4-6cf417402b0a', 'Cesar J. Barajas', '2022-12-01', 'month', '2026-12-03', '2018-12-01', 'month', 'elected', 'lapuentewater.com/uploads/files/Minutes/Item%206,%20A%20-%20Draft%20Minutes%20Aug%2027,%202018_1.pdf; lapuentewater.com/uploads/files/Agenda%20Packets/Jan.%2014,%202019%20-%20%20Board%20Meeting%20Agenda%20Packet.pdf'),
  ('58e97143-61ef-53f0-b8f2-0bc00cbc4268', 'b90cc4e4-57f3-41b2-9a19-64c218164466', '2c58eb7a-1366-476d-be47-703288f5ac51', 'David E. Argudo', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'lapuentewater.com/governance/election-voter-information/; results.lavote.gov/text-results/4193'),
  ('d6c4ef79-f41e-53b7-8620-a6317f9f5c1d', 'dcb3d1e2-8206-594c-a17c-bffbbc155eab', 'b4f35832-5e8e-46f9-a1b2-2e9b792f3e26', 'William R. Rojas', '2024-12-01', 'month', NULL, '2009-08-01', 'month', 'appointed', 'lapuentewater.com/governance/board-of-directors/'),
  ('0dda343c-b020-59b0-b8fa-ee230b8d0f66', 'cd1d1650-1d8e-599a-aacf-2225da08b7c8', '47592eb9-72b4-4a44-8a31-dec905fac32c', 'Vanessa Hsu', '2024-12-01', 'month', NULL, '2021-03-09', 'day', 'appointed', 'threevalleys.com/uploads/210421%20BOARD%20PACKET%20-%20Regular%20Meeting.pdf; assets-us-01.kc-usercontent.com/0234f496-d2b7-00b6-17a4-b43e949b70a2/7a71ffdb-1946-4a1a-b18f-542bd22002bc/112624_Agenda.'),
  ('9a369476-b10a-5fd8-a708-7a33d6e84dfd', 'd3c6eadd-7612-5806-9e78-523bbc515cfb', '09e862a0-6c69-4a71-add5-47a9e5dcd6e9', 'Robert W. Lewis', '2022-12-01', 'month', NULL, '1993-12-01', 'month', 'unknown', 'acwa.com/news/rowland-water-district-honors-longstanding-board-member-for-30-years-of-service/; acwa.com/news/experienced-leadership-remains-for-rowland-water-district-customers/'),
  ('82dd2703-56c4-532d-bc07-bd6b088df57b', '7ef897d2-a0d4-5dd9-bd93-d275922b2b19', 'dafe082a-aef3-4fe7-b625-b2ee0e048362', 'Szu Pei Lu-Yang', '2022-12-01', 'month', NULL, '2006-01-01', 'year', 'unknown', 'acwajpia.com/2023-executive-committee-election-candidates/; acwa.com/news/experienced-leadership-remains-for-rowland-water-district-customers/'),
  ('cb955224-acc2-5fb0-9d16-dba23ddd6699', 'd2aaf62b-7182-52db-a4db-2d98e884a848', '890c9655-aa60-4e12-9087-e245f1b5f91a', 'Carlos Goytia', '2022-12-01', 'month', NULL, '2010-12-01', 'month', 'elected', 'lavote.gov/documents/nov-2-2010-statement-of-votes-cast.pdf; threevalleys.com/board-of-directors/division-i'),
  ('e92475b2-a186-52b4-b39c-6ddf4d8b6624', 'd7236433-9329-5731-aeec-92e7cae3341c', '539f4a25-b423-44e0-9773-1bc03af0c793', 'David De Jesus', '2024-12-01', 'month', NULL, '1997-01-01', 'year', 'unknown', 'threevalleys.com/board-of-directors/division-ii; threevalleys.com/board-of-directors'),
  ('2bef41e5-19c4-5d07-92c0-2c89f503efd0', 'a1a0aaa3-b1e7-5206-8659-f04583c8bd64', '78b586e1-6360-4d20-9431-44619e73a6d0', 'Bob Kuhn', '2024-12-01', 'month', NULL, '1997-01-01', 'year', 'unknown', 'threevalleys.com/board-of-directors; threevalleys.com/board-of-directors/division-iv'),
  ('ed2fa202-17e5-54ba-9284-0bbd37a64479', '7e6492f7-37cc-53ad-828d-d4e0717e0372', 'dd34b124-49cf-4106-87f0-b3e2098be3f6', 'Jody Roberto', '2022-12-01', 'month', NULL, '2020-01-20', 'day', 'appointed', 'threevalleys.com/uploads/files/OtherReports/200121%20Jody%20Roberto%20Appointed%20to%20Board.pdf; threevalleys.com/uploads/261216%20Board%20Packet%20Regular%20Meeting%20revised.pdf'),
  ('54b34075-4e21-5705-a9af-c5c98fde4021', '673251bb-3a59-5a92-ba7c-67929c67a6dc', '8b289a0a-33eb-43d8-9ffb-75ca9c28d6d6', 'Mike Ti', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'threevalleys.com/board-of-directors; threevalleys.com/uploads/201216%20Approved%20Minutes%20-%20Regular%20Meeting.pdf'),
  ('3528c5ed-7b5a-540b-a6db-038646945d32', 'fc489e94-38a4-5a79-a094-e13a96379781', '174cec44-ce82-4560-808a-2bc37a3995e8', 'Javier E. Vargas', '2024-12-01', 'month', NULL, '2019-01-28', 'day', 'appointed', 'vcwd.org/AgendaCenter/ViewFile/Minutes/_01282019-16; results.lavote.gov/text-results/4193'),
  ('fd709065-c549-5c4b-93db-017ed09f90ff', 'f4550d05-abc9-5ac7-86b0-f6ccce289787', '86e7d414-d6d7-4791-ae34-6ac20a2a41aa', 'Jazmin Leos', '2022-12-01', 'month', '2026-12-03', '2018-12-01', 'month', 'elected', 'vcwd.org/ArchiveCenter/ViewFile/Item/89; newsbreak.com/news/5079926080417-valley-county-water-district-announces-2027-board-leadership'),
  ('2762ee92-23c1-5f96-ab7f-0b2c118af551', 'ae620aae-a1e0-563d-8491-a8716b092c3b', 'a400aca1-5a9d-4390-bfac-518cb81ca633', 'Ralph Galvan', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4193; vcwd.org/AgendaCenter/ViewFile/Minutes/_12232020-123'),
  ('e4c02954-23c2-5db4-8349-acf69d405c27', 'b8e8ef31-3cfd-55c2-b974-bd830b667b9b', 'ca852779-b50c-4a50-ba5b-307b35f108dc', 'Jerry Tang', '2024-12-01', 'month', NULL, '2019-02-15', 'day', 'unknown', 'walnutvalleywater.gov/about-us/board-of-directors/'),
  ('15c56c6a-2394-503a-8395-ed00ad89fbfd', '2091d942-0d57-5843-9da0-9fcaa2293e0e', '507f215a-e463-43ba-971a-38e5dc1f3090', 'Theresa Lee', '2022-12-01', 'month', '2026-12-03', '2016-01-19', 'day', 'unknown', 'walnutvalleywater.gov/about-us/board-of-directors/'),
  ('86cea934-5306-56f0-bbb6-db291a14b4bf', 'a3cf175a-89fb-527a-a6f6-0ef5a6519780', 'fda265b0-1e12-452a-93a3-5df167693178', 'Henry Woo', '2024-12-01', 'month', NULL, '2023-02-13', 'day', 'appointed', 'walnutvalleywater.gov/about-us/board-of-directors/; walnutvalleywater.gov/wp-content/uploads/2023/02/02-09-23-M-Special.pdf'),
  ('2fca5dbc-3fd4-5a84-8ac3-e3c9842b35ea', '8c3e62cb-8a17-5817-8c13-8277ceb1ac35', '387ddadd-c93d-45e9-a89a-6caefff4b85f', 'Steven Hofbauer', '2024-12-01', 'month', NULL, '2022-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4300; avpress.com/news/olivarez-hopes-to-regain-healthcare-district-board-seat/article_4c03b45a-4b01-11ef-8a81-17df6c96360a.ht'),
  ('07144595-a590-5495-b4a8-956d301ee7c5', 'd0ef8bf7-47c1-5a38-ad86-97dc731ee387', 'da6a97fa-b5cc-4592-a013-056ae51c7f2e', 'Kristina Hong', '2024-12-01', 'month', NULL, '2016-12-01', 'month', 'elected', 'results.lavote.gov/text-results/3496; avpress.com/news/new-hospital-board-members-sworn-in/article_1f32e9c8-3935-11eb-9062-03b8825c3437.html'),
  ('7075f851-e412-521a-a47c-f55e27aab562', '68d26472-f0a4-55c0-ae9d-75ad6c35387f', '35075d6b-d5ff-4e98-b63c-58a03521f136', 'Don Parazo', '2022-12-01', 'month', NULL, '2002-01-01', 'year', 'elected', 'antelopevalleyinsider.com/a/av-healthcare-district-swears-in-board-members-new-hospital-antelope-valley-medical-center; content.lavote.gov/docs/rrcc/documents/list-of-offices-booklet-8-14-2026-v-2-215228167.pdf'),
  ('a8b1f487-8bfc-53e9-b73a-144686ba9a86', '8928c626-36a6-542b-80d6-dcadd03aeb18', '6efb5069-7aaa-4ed1-b268-d36a22bfef69', 'Abdallah Farrukh', '2024-12-01', 'month', NULL, '2000-01-01', 'year', 'elected', 'avpress.com/news/new-hospital-board-members-sworn-in/article_1f32e9c8-3935-11eb-9062-03b8825c3437.html; results.lavote.gov/text-results/3496'),
  ('c89743db-7318-5cb3-8a13-120ea82eaea6', '253ad3cf-32e5-5a34-a3e2-00d45317f17b', '65fe74ab-ef0f-43fd-8a22-180ba4f1f8f2', 'George M. Lane', '2024-12-01', 'month', NULL, '2021-02-09', 'day', 'appointed', 'avek.org/files/f41173eb8/21.01.03+George+Lane+Appointed+to+Board+Press+Release+V02+Final.pdf; avek.org/files/92077e09d/25.01.15+AVEK+Press+Release+Oath+and+Officers+POSTED.pdf'),
  ('f748a8c7-29b7-5f42-85da-0272170dcc8a', '8f380e12-30e6-50ab-90cb-19cad479c33b', '9f80ecf6-3bd6-4f88-bf28-f1961f7871e8', 'Robert A. Parris', '2022-12-01', 'month', NULL, '2014-03-01', 'month', 'appointed', 'avek.org/files/8f49c416d/AVEK_Press+Release_Directors+Oath_Elect+Shelley+Sorsabal.pdf'),
  ('157c382f-3126-5af8-bd47-9d864cf7c896', '04420120-e80f-56cc-ba96-7b241e36bca0', '25382f33-7be3-4477-bcab-54d11af72c1b', 'Audrey T. Miller', '2024-12-01', 'month', NULL, '2019-11-12', 'day', 'appointed', 'avek.org/files/333cd8849/19.11.20+Director+Audrey+Miller+Press+Release+V03+Final.pdf; avek.org/files/92077e09d/25.01.15+AVEK+Press+Release+Oath+and+Officers+POSTED.pdf'),
  ('631c221a-dd0c-52b8-bd3b-052376a21fd2', 'ec015b62-3eb9-5d15-a916-e2d9ef636fbd', 'c9a8d92b-892c-4bd0-886d-9a4d90e383bd', 'Gary Van Dam', '2024-12-01', 'month', NULL, '2017-01-01', 'month', 'elected', 'avek.org/files/92077e09d/25.01.15+AVEK+Press+Release+Oath+and+Officers+POSTED.pdf'),
  ('b2aeca90-2ff4-5ffe-80b8-600c26cb7218', 'd4eea263-27f9-5b4c-a520-89351e000eff', 'cc24db37-5118-455d-8cba-eadb473255a5', 'Scott Kellerman', '2024-12-01', 'month', NULL, '2022-04-11', 'day', 'appointed', 'palmdalewater.org/wp-content/uploads/2022/04/minutesSpecial4-11-22.pdf; palmdalewater.org/wp-content/uploads/2022/12/PWD_Press_Release_BOD_2022.pdf'),
  ('f0b8d24c-7e98-59bb-8375-2294a6c1175f', 'e18c2e6e-a096-4043-b5f4-c414401ea08a', 'ef671b53-b4b5-4f1d-8b5d-0cb8bd249b0f', 'Cynthia Sanchez', '2024-12-01', 'month', NULL, '2024-02-12', 'day', 'appointed', 'palmdalewater.org/wp-content/uploads/2024/02/MinutesSpecial2-12-24.pdf; palmdalewater.org/governance/board-of-directors/'),
  ('888692ce-14ee-57fb-9565-b6c83efe48ad', 'f4ecf9b9-25c7-577d-be15-d7c4608ec871', '6e89ac5e-490f-4fdf-a1ec-7b8254287130', 'Kathy Mac Laren-Gomez', '2024-12-01', 'month', NULL, '2011-12-14', 'day', 'elected', 'palmdalewater.org/wp-content/uploads/2014/08/Minutes_20111214_Regular.pdf; palmdalewater.org/wp-content/uploads/2021/10/PWD_Press_Release_BOD_2020.pdf'),
  ('d9ddcadb-6cd1-5bf0-b730-bf6ddcc76ed3', 'ed444d27-f39d-53c0-b90e-a7162a564755', 'f3396af6-6803-4d06-8825-a445d5ec670f', 'Gary R. Martin', '2025-01-01', 'month', NULL, '2018-01-01', 'day', 'unknown', 'yourscvwater.com/sites/default/files/SCVWA/newscenter/Press%20Release/2023/SCV-Water-2023-Board-Leadership-5th-Anniversa; yourscvwater.com/sites/default/files/2025-01/SCV-Water-Board%20Approved-Meeting-Minutes-January-7,-2025.pdf'),
  ('6c3a206d-a1be-591c-9a1b-3d25b3661303', 'ee381f84-a2b2-4059-8ba2-8a2f5721eab4', 'f5c7052d-48d2-4c8e-8ba9-23c49e95eb60', 'Bill Cooper', '2023-01-01', 'month', NULL, '2018-01-01', 'day', 'unknown', 'yourscvwater.com/sites/default/files/SCVWA/newscenter/Press%20Release/2018/2018-01.17-Press-Release_SCVWA-Leadership_FIN; yourscvwater.com/sites/default/files/SCVWA/board-meetings/2022/SCV-Water-Board-Approved-Meeting-Minutes-January-3-2023-1'),
  ('5b24e7be-1318-5cb9-b365-766c147c6b48', '4d4f85a7-d6d1-4d78-aa78-cd8070489ba4', 'ccfe59bb-c4fe-4246-b600-c37cc70ba089', 'Piotr Orzechowski', '2025-01-01', 'month', NULL, '2021-01-01', 'month', 'elected', 'yourscvwater.com/sites/default/files/SCVWA/newscenter/Press%20Release/2023/SCV-Water-2023-Board-Leadership-5th-Anniversa; yourscvwater.com/sites/default/files/SCVWA/board-meetings/2021/SCV-Water-Board-Approved-Meeting-Minutes-January-6-2021.p'),
  ('154455fa-307b-5154-8268-9a795417c6a4', '59b23844-46ec-5224-80aa-a861a55f1f74', '2c532ea7-5aa2-451e-b3c9-5a8894a70c46', 'Kenneth J. Petersen', '2025-01-01', 'month', NULL, '2022-09-08', 'day', 'appointed', 'yourscvwater.com/sites/default/files/SCVWA/newscenter/Press%20Release/2022/2022.09.08-New-SCV-Water-Board-Member-Appoint'),
  ('825ff0d5-43a3-5168-9a2a-874794ccdedf', '25c2618f-f7bc-5af7-b893-ec5968557104', '9ce1b6ff-fb27-48c5-8199-6fa63f8c6950', 'Maria Gutzeit', '2023-01-01', 'month', NULL, '2022-05-01', 'month', 'appointed', 'yourscvwater.com/sites/default/files/SCVWA/board-meetings/SCV-Water-Board-Approved-Minutes-May-17-2022.pdf; yourscvwater.com/sites/default/files/SCVWA/newscenter/Press%20Release/2023/SCV-Water-2023-Board-Leadership-5th-Anniversa'),
  ('3d02f794-f18e-57cf-9510-697e402050f0', '6bb02c38-3f52-5a18-9a4a-e11695ff5dd0', 'eabe847e-637a-483a-b4a7-ce066a099bee', 'Kathye Armitage', '2025-01-01', 'month', NULL, '2021-01-01', 'month', 'elected', 'yourscvwater.com/sites/default/files/SCVWA/board-meetings/2021/SCV-Water-Board-Approved-Meeting-Minutes-January-6-2021.p; yourscvwater.com/sites/default/files/2025-01/SCV-Water-Board%20Approved-Meeting-Minutes-January-7,-2025.pdf'),
  ('d5798bbb-cae9-5663-a309-98310e422ec2', 'b446c42f-82e7-5489-9141-33a22631226f', '21394160-35a2-4a36-a413-36b1b41d2e04', 'Anthony Castaneda', '2022-12-01', 'month', NULL, '2021-10-14', 'day', 'appointed', 'gvcwd.org/documents/1337/1021RM_Mins.pdf'),
  ('68cb5cbb-d34f-5e58-b418-a1ef76f111d5', 'de06e41b-ddc2-5d9e-8832-1d92ecf184a8', 'f521330d-02f2-473c-9bb8-8868dec1bd46', 'Allen G. Flick, Sr.', '2022-12-01', 'month', NULL, '2005-12-01', 'month', 'elected', 'qhwd.org/allen-g-flick-sr; qhwd.org/files/bd3e83e21/Agenda+Packet+12.17.2026.pdf'),
  ('aa2199d0-f32e-500f-af5e-4f71f93fcb49', '61aa82e4-16e1-5b7b-90b4-e2bf80b01636', '2b465d17-38ee-4550-8f24-4f6d0d7647f0', 'Lance Pierson', '2024-12-01', 'month', NULL, '2021-10-21', 'day', 'appointed', 'qhwd.org/files/d85bb97f2/2021-November-18-Agenda-Packet.pdf; qhwd.org/lance-pierson'),
  ('84815b94-c5ea-5735-9a22-9a58f2df20b9', '811f3409-b765-52a1-8431-c6b515b25caa', '7dbe1231-28fa-4a6f-8175-e5165b6974fd', 'Dan Massari', '2024-12-01', 'month', NULL, '2023-07-20', 'day', 'appointed', 'qhwd.org/files/ff9abbb96/2023-August-17-Agenda-Packet.pdf; qhwd.org/files/e55157eed/Agenda-Packet-July-2023-BOD-meeting.pdf'),
  ('ed208c34-6374-515e-a28b-645827ec378d', 'c9339251-71e4-554b-8cf6-12fd7f67c101', '87f5b03a-560d-429b-b40a-0f56dc364318', 'Sheldon A. Carter', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'qhwd.org/sheldon-a-carter; results.lavote.gov/text-results/967'),
  ('9bdeb46b-1b02-5056-adf9-6a81a3324289', 'c1c1ff41-7ada-56d6-9078-f5f1e906b6e4', '30dc363c-7792-4148-a81e-bea462bc670e', 'Rod Holtz', '2022-12-01', 'month', NULL, '2021-08-19', 'day', 'appointed', 'qhwd.org/files/2b6755639/September-16-2021-Agenda-Packet.pdf; qhwd.org/rod-holtz'),
  ('5715aa13-060d-57be-aeb3-182ce13513bc', 'c298be65-c8ae-5abe-8be6-48a0348390f1', '1e313cfa-4d2c-4972-b87e-e58a4e76969d', 'Brian Richmond', '2024-12-01', 'month', NULL, '2021-08-24', 'day', 'appointed', 'wvcwd.myruralwater.com/documents/1675/MINUTES_REG_AUG_2021.pdf; wvcwd.myruralwater.com/documents/1675/WCVWD_December_2024_Board_Minutes_000028.pdf'),
  ('519c3143-2ec7-5c52-8780-8c999dbd5003', 'c950eeaa-9fb9-589b-85ab-0b712388d308', '69563547-574c-45ab-a0d2-2be75ebc56f0', 'James D. Bodnar', '2022-12-01', 'month', '2026-12-03', '2009-12-01', 'month', 'elected', 'cvwd.com/board-of-directors/2026-board-president/; crescentavalleyweekly.com/news/11/07/2013/and-the-winners-are/'),
  ('1523a4b0-3b86-53b7-ae0e-48ec2121b876', '181e7eb5-e831-595a-8bbd-f174e9c4e43f', 'a0f530e9-93ee-4a8d-baf7-61df44670465', 'Jennifer T. Valdez', '2024-12-01', 'month', NULL, '2024-01-09', 'day', 'appointed', 'wp.cvwd.ccsdesigns.com/wp-content/uploads/files/agendas_packets/2024/01232024%20Final%20Packet.pdf; crescentavalleyweekly.com/viewpoints/02/29/2024/news-from-the-cvwd-6/'),
  ('dff280a1-6c34-567a-acbe-cb487970d6a3', 'a016b00f-a620-5fcf-b825-9679ca15deff', '2a65b715-77b9-4705-a2a2-126e4a79b926', 'Sharon S. Raghavachary', '2024-12-01', 'month', NULL, '2019-06-04', 'day', 'appointed', 'cvwd.ccsdesigns.com/wp-content/uploads/files/agendas_packets/2019/june/06112019rmp.pdf; crescentavalleyweekly.com/?p=105636'),
  ('f3195e82-9666-5a2c-aa71-b77d98b85e36', 'd385364f-5adc-5662-b8e9-b64810ed33e6', '64c65b91-e3b2-4a0e-9e0f-628432fc8791', 'Garry Bryant', '2024-12-01', 'month', NULL, '2011-09-01', 'month', 'appointed', 'fmwd.com/board-members'),
  ('a1a0d946-d66e-5654-9d82-0f30076842d6', 'c8fe09b8-2d92-5512-843a-334652245540', '9091319f-3604-4561-a99d-fc28cee9059a', 'Ladrena Dansby', '2024-12-01', 'month', NULL, '2005-01-01', 'month', 'appointed', 'fmwd.com/board-members'),
  ('560daaaa-e052-574c-94ae-27dec60d83bb', 'c441a0d6-e6fd-5903-ad7c-c856e28dea49', '46c3b762-b4cd-43fd-bf68-790c08c252a9', 'John Feliton', '2024-12-01', 'month', NULL, '2024-04-23', 'day', 'appointed', 'kinneloairrigation.specialdistrict.org/files/765b77a33/KID+Regular+Meeting+Minutes+20240423_APPROVED.pdf; kinneloairrigationdistrictca.gov/board-of-directors'),
  ('b376b221-442e-5f84-8c7a-5d7e4ee807ec', 'c02cb88c-d66a-58d0-a172-906918fc9ab5', '726918ae-c9f5-4d07-b930-6f21bec12475', 'Gordon Johnson', '2022-12-01', 'month', NULL, '2013-01-01', 'year', 'unknown', 'kinneloairrigation.specialdistrict.org/files/613813e6c/Board+Officer+Listing+by+Year.pdf; lavote.gov/docs/rrcc/Election-Info/11072017_final-list-candidates-not-on-ballot.pdf'),
  ('03f394cd-91bf-5c82-acfc-22bc74f2fbd8', '8d56add4-56af-5ce7-a169-1df38136e6f8', '02d324a8-35ef-4a3c-88a6-5be9c3566ba6', 'Timothy Eldridge', '2024-12-01', 'month', NULL, '2023-03-31', 'day', 'appointed', 'kinneloairrigation.specialdistrict.org/files/cf13afdda/KID+Special+Minutes+20230331_Approved.pdf; kinneloairrigationdistrictca.gov/files/8c5070647/KID+Regular+Minutes+20231128_FINAL.pdf'),
  ('38797133-ee79-55f6-93e4-d137523723de', '01a625e7-f3ba-538d-8ec0-fb627ce190de', '4c77f2b4-c0c7-4aff-8fd9-c68427e9fb9f', 'William Opel', '2024-12-01', 'month', NULL, '2023-12-19', 'day', 'elected', 'kinneloairrigationdistrictca.gov/files/3acf471bb/KID+Regular+Meeting+Minutes+20231219.pdf; kinneloairrigationdistrictca.gov/files/4eb2fa5c2/KID+Regular+Minutes+20230822a_Final.pdf'),
  ('b9d4e93c-f637-5b0a-b9dd-b532a9a98192', '947d49a4-158e-5484-8bc7-7111358bde9a', 'eef5ba04-8648-4605-a0a8-94034c48387f', 'Marv Collins', '2024-12-01', 'month', NULL, '2019-06-11', 'day', 'appointed', 'lcidwater.com/wp-content/uploads/2023/04/June-11-2019-Minutes.tif'),
  ('62aba8cb-01d6-5e10-b434-e4f20e26d34c', '93bef9d9-c4a4-5fb0-934f-5eebd66d7411', '7388daf8-a329-4c1b-81d5-849f1522c728', 'Leonard E. Polan', '2024-12-01', 'month', NULL, '2012-12-01', 'month', 'elected', 'lvmwd.gov/leonard-e-polan; lvmwd.gov/board-of-directors'),
  ('0d6318dc-8662-5f4a-9f2e-1f2aee38e53a', '6f89aba8-26c6-5378-a317-3ed43e408669', '44734ba4-d4c6-4266-ba21-40f8de872634', 'Jay Lewitt', '2022-12-01', 'month', NULL, '2014-12-01', 'month', 'elected', 'lvmwd.gov/jay-lewitt; lvmwd.gov/board-of-directors'),
  ('8bdc891c-bd6a-5b58-ae98-1c725b1b3516', '02a2bd53-3d9c-51b9-89f1-c40f242a0d51', '083a99b2-6213-43e6-b6d1-525a8202a99d', 'Mark Perumean', '2024-12-01', 'month', NULL, '2009-12-01', 'month', 'appointed', 'lhhcwd.com/board-directors.html; lavote.gov/documents/svc/11082011_COM.pdf'),
  ('07a06f93-d93a-5bc7-b6de-a6334e0897da', '6e9bfef1-25fe-59e8-a3ab-c7f61cffc60d', 'faa86a71-5cb9-46ee-b499-789c66d7177a', 'Brad Cooke', '2022-12-01', 'month', NULL, '1997-12-01', 'month', 'elected', 'lhhcwd.com/board-directors.html; lavote.gov/Documents/Election_Info/11052013_final_list_of_qualified_candidates_to_appear_on_the_ballot.pdf'),
  ('1682503b-6628-51f4-9287-6bca588f16fe', '217722b4-55b3-5a6f-b83b-f53d827099b7', '8248936d-196a-4273-8597-afc20d4dbcb9', 'Karen Baroldi', '2022-12-01', 'month', NULL, '2016-07-26', 'day', 'appointed', 'lhhcwd.com/_pdf/Minutes-July-26-2016.pdf; lhhcwd.com/board-directors.html'),
  ('23d61f5b-3ca9-5076-92ab-024f6fc152e6', 'bd36b16c-9973-5830-8400-39eb548fea1a', 'b45b011b-a485-46f5-927e-257136e3633b', 'James Crabb', '2024-12-01', 'month', NULL, '2019-12-19', 'day', 'appointed', 'lhhcwd.com/_pdf/Minutes-December-19-2019.pdf; lhhcwd.com/board-directors.html'),
  ('1f4d8f1f-710b-5fc6-82ae-d14752ccb344', '103c3da4-610f-5ce6-abe9-0055b947b542', '2faeb9c2-bc7a-4712-8678-afd49752c7dc', 'Pam McVicar', '2024-12-01', 'month', NULL, '2009-03-01', 'month', 'appointed', 'lhhcwd.com/board-directors.html; lavote.gov/documents/nov-3-2009-consolidated-election-candidate-handbook.pdf'),
  ('f9553b6d-68c8-55a2-a4f1-fe90a5e2c62a', 'f2bb89a4-99e3-591b-9e2f-35c046b1aae0', '9ff505d1-3403-4c41-92c6-161dd15a4d53', 'Dennis Azevedo', '2024-12-01', 'month', NULL, '2011-12-01', 'month', 'elected', 'lavote.gov/documents/final-list-of-qualified-candidates-.pdf; lavote.gov/documents/svc/11082011_COM.pdf'),
  ('562add0d-ae52-5f50-816a-9096bbfc8cc5', '8440be8a-43ed-5ce0-bd6c-ee15080e2235', '2ad1fc4b-acaf-483d-9845-f2b8c2b868c5', 'Joseph Velasco III', '2022-12-01', 'month', NULL, '2008-02-01', 'month', 'appointed', 'odwd.org/about-us/members-of-the-board/; lavote.gov/Documents/Election_Info/11052013_final_list_of_qualified_candidates_to_appear_on_the_ballot.pdf'),
  ('b4024aad-5ee3-548e-bb60-651ed1743e3f', 'af4ca5f5-642f-5097-95cc-aaebfff3bbdb', 'b56379e4-2287-42d1-b734-c3ba27c4eaf4', 'Yvette Stevenson-Rodriguez', '2024-12-01', 'month', NULL, '2007-12-01', 'month', 'elected', 'lavote.gov/documents/final-list-of-qualified-candidates-.pdf; lavote.gov/documents/nov-6-2007-statement-of-votes-cast.pdf'),
  ('d5703bbe-6260-56ec-8fee-0d7554eb2ee6', 'a610ed2d-2ad1-57b3-9244-8ee2a8115521', 'a466bae7-7a94-4977-885e-23c68083d289', 'Denise Dolor', '2022-12-01', 'month', NULL, '2018-01-01', 'year', 'unknown', 'odwd.org/about-us/members-of-the-board/; lavote.gov/Apps/CandidateList/Index?id=3861'),
  ('82270457-58c5-5d16-9866-2f24ffbfb896', '337b5faa-8b51-586d-9657-f8b2ee95af1c', 'da31036b-0879-4435-8220-7405d7a92734', 'Victor Caballero', '2022-12-01', 'month', NULL, '2009-12-01', 'month', 'elected', 'picowaterdistrict.net/governance/; lavote.gov/Documents/Election_Info/11052013_final_list_of_qualified_candidates_to_appear_on_the_ballot.pdf'),
  ('dcc652f5-ebcd-5445-a9a4-7f4f56283826', '6227cbad-8dad-5607-bf80-a043ab4f08ff', '6db01bf2-3a6b-4df4-87c1-2374cddb6dc4', 'David Raul Gonzales', '2024-12-01', 'month', NULL, '2011-12-01', 'month', 'elected', 'picowaterdistrict.net/governance/; lavote.gov/documents/svc/11082011_COM.pdf'),
  ('84c44468-866f-5cf9-b60a-26f2fff70860', 'dd99ed5b-8fae-558a-adcf-e6e3b75457d8', '082c0f22-7781-4026-aa04-1c81550a43e9', 'Raymond M. Rodriguez', '2022-12-01', 'month', NULL, '2021-02-16', 'day', 'appointed', 'picowaterdistrict.net/wp-content/uploads/2021/06/2-17-21-signed-minutes.pdf; picowaterdistrict.net/wp-content/uploads/2021/06/2-03-21-signed-minutes.pdf'),
  ('6eae810b-919a-5052-a886-f8ec691eb2e3', 'd27b3e62-51ff-5d27-9ac7-3672de154364', '7c7e80ae-feaa-46c1-89ad-090dd03a3de2', 'Pete Ramirez', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'picowaterdistrict.net/wp-content/uploads/2021/06/1-13-21-signed-minutes.pdf; results.lavote.gov/text-results/4193'),
  ('303b26e4-ca9b-5c9e-a634-79744e8fede8', '0c7912f3-b922-575a-96c5-58aebdf20252', 'a29942f4-fb4b-41f6-ace1-e9d176372218', 'Charles DeLaTorre', '2022-12-01', 'month', NULL, '2013-12-01', 'month', 'elected', 'lavote.gov/Documents/Election_Info/11052013_final_list_of_qualified_candidates_to_appear_on_the_ballot.pdf; lavote.gov/documents/svc/11052013_COM.pdf'),
  ('5b3dcb45-b424-5983-a756-77ab380971ff', '499bc369-6468-5977-9f67-6520755ad9f2', 'c53dabac-9e52-4131-a43a-25196c3f0f62', 'Domingo Sauceda', '2022-12-01', 'month', NULL, '2021-01-01', 'year', 'unknown', 'transparentcalifornia.com/salaries/2021/san-gabriel-county-water-district; sgcwd.specialdistrict.org/files/d65eb418f/SGCWD_NL_Summer_2021_Digital-1.pdf'),
  ('505f1321-b3c5-5d37-8df4-3e1e0cb20cb2', '81c74a05-bdac-52d6-b654-5cffe13f9495', 'e49fceb9-ca65-484e-8776-856bf55aeac8', 'Andres Ramos', '2022-12-01', 'month', '2026-12-10', NULL, 'unknown', 'elected', 'compton.edu/district/board-of-trustees/docs/agendas/2007/12_18_2007_agenda.pdf; compton.edu/district/board-of-trustees/index.aspx'),
  ('0fc4b4cf-0f95-5ec9-a3bc-d843514d84d4', 'af063cd9-f6d2-5b0a-bab4-f1aa6d501c07', '073e584f-06db-4aaf-aee1-6a456d8d827d', 'Anthony J. Lima', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'threevalleys.com/uploads/files/meetings/2018%20Board%20Minutes/20180905%20Minutes%20-%20Regular%20Meeting.pdf; assets-us-01.kc-usercontent.com/0234f496-d2b7-00b6-17a4-b43e949b70a2/7a71ffdb-1946-4a1a-b18f-542bd22002bc/112624_Agenda.'),
  ('44054166-a6d7-539f-8316-7dcb8032d890', 'e29707c9-5dae-5604-93bd-6c777d0ffbd1', 'bd865760-db9d-467c-86c0-ec35f776e1aa', 'John E. Bellah', '2022-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'patch.com/california/diamondbar-walnut/rowland-water-district-board-members-reappointed-to-posts; acwa.com/news/experienced-leadership-remains-for-rowland-water-district-customers/'),
  ('9307fb86-a1f3-56ba-a114-a750437335ec', '62b019e0-eac0-5cce-8ec2-002e596b9b1b', 'e9eb3d14-bbc1-4454-88d6-c981966d0aa8', 'David L. Muse', '2022-12-01', 'month', '2026-12-03', NULL, 'unknown', 'unknown', 'vcwd.org/ArchiveCenter/ViewFile/Item/66; vcwd.org/ArchiveCenter/ViewFile/Item/65'),
  ('e643e8f4-ad91-5216-affb-3242300814f0', 'ce0e6df0-7778-5804-b8b7-3a8bb6d07cc1', 'f4233c28-0994-49c0-91c3-638acd57e513', 'Russell Delgado', '2024-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'gvcwd.org/documents/1337/1.0-RM_Agenda_0124.pdf; gvcwd.org/board-meetings'),
  ('690f33fd-07a9-5e7c-9225-efe88eed7b42', 'e2474b89-e0fd-578f-bc16-c2fd9930550a', '17a7e536-da15-4537-85de-760b284b2d23', 'Guy Joe Randles', '2022-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'gvcwd.org/documents/1337/0120RM_Mins.pdf; gvcwd.org/board-meetings'),
  ('acb1c9be-22ca-5ccb-b488-f14382791495', 'ffed0a3b-1cd8-5327-960e-c6ffa2f3875a', '57d4306d-9bea-4e72-bea7-b48dd54580ac', 'Jess W. Baker', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'lavote.gov/docs/rrcc/election-info/11052019_FINAL-LIST-OF-QUALIFIED-CANDIDATES-TO-NOT-APPEAR-ON-THE-BALLOT.pdf; palmranchid.com/bod.html'),
  ('313e6920-6ddb-5393-ac5a-cab54086041a', '0b4d0628-0265-5e7c-ab5b-fd0dfaa379c1', '88335e8e-6d14-4bad-915c-54efb819ccd9', 'Brett M. Valasek', '2022-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'lavote.gov/Apps/CandidateList/Index?id=3752; lavote.gov:443/docs/rrcc/Election-Info/11072017_final-list-cancelled-elections.pdf'),
  ('f5ac65b1-91fc-55ce-935c-15e0d4c626da', 'da18f742-8423-5c7c-b3e3-d64f21eae735', 'b465957e-ecd3-4801-aeda-238094defe0c', 'Brian C. Skelton', '2024-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'lavote.gov/docs/rrcc/election-info/11052019_final-list-cancelled-elections.pdf; lavote.gov/Apps/CandidateList/Index?id=4324'),
  ('92eaa733-5178-563c-9f57-1c97b4f9d582', '1489605a-8847-540a-8dea-da2db9c2d89d', '0cb6e5c7-ec4d-40b3-9c14-22c1475931c1', 'Don R. Berry', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'lavote.gov/docs/rrcc/election-info/11052019_FINAL-LIST-OF-QUALIFIED-CANDIDATES-TO-NOT-APPEAR-ON-THE-BALLOT.pdf; palmranchid.com/bod.html'),
  ('e705093c-fed8-5b45-9e86-3065f285411c', '098e2ba4-7ab5-58bf-b96d-4eac15fecde8', 'dc2e67ed-0bc9-45f9-8957-50cacb5b19dd', 'Lisa Ballentine', '2024-12-03', 'day', NULL, NULL, 'unknown', 'appointed', 'lavote.gov/Apps/CandidateList/Index?id=4053; wvcwd.myruralwater.com/documents/1675/WCVWD_December_2024_Board_Minutes_000028.pdf'),
  ('f42d5977-8a96-555b-980d-56e1d094553d', '702b5de8-d74a-54ce-a858-ecb905e2edb4', '74f6005e-7254-4960-82ed-81dca448ad39', 'Brenda L. Swanney-Caropino', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'lavote.gov/Apps/CandidateList/Index?id=4193; lavote.gov/Apps/CandidateList/Index?id=4324'),
  ('6e78a1ec-3af9-521b-9035-95b6588b4034', 'd8a607e5-d3a8-5bc9-8cf8-e5cc68357517', 'e4107c52-0165-4cc9-a8a2-b9f2c5b29892', 'Mirta Abel', '2022-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'lavote.gov/Apps/CandidateList/Index?id=4300; wprpd.specialdistrict.org/files/0965e04e6/Exibit+E+-+NOTICE+OF+NO+ELECTION+-+Westfield+Recreation+and+Park+District+.pdf'),
  ('31abbc17-9925-52be-be6b-497699266321', '88e25771-19e5-5536-bd34-5000decee6c8', '8079206b-8566-45f9-b27d-9b41fcacd9a5', 'Alan R. Hoffman', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'lavote.gov/Apps/CandidateList/Index?id=4193; lavote.gov/docs/rrcc/election-info/11032020_cancelled-elections.pdf'),
  ('85afaff1-6b69-56fa-aef1-3f3556c4bd5c', '410e1685-9d85-5020-8e47-b03a3a475764', '079bda14-ba43-40fb-b15a-b622e8cf02d2', 'Richard H. Myers, Jr.', '2022-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'file.lacounty.gov/SDSInter/bos/sop/103958_110999.pdf; assets-us-01.kc-usercontent.com/0234f496-d2b7-00b6-17a4-b43e949b70a2/40d501f7-884b-4b9c-ae9b-db752cc973d8/111026_Agenda.'),
  ('b7d887ca-22c5-51fc-a46d-429d269ae349', '3dd2c797-cfd2-5444-b8fc-86b5bee1f284', '764d0d91-02cd-4de0-9b4d-053f9ddc2cb5', 'Spencer Soohoo', '2024-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'lavote.gov/Documents/Election_Info/11032015_Candidates-Final.pdf; file.lacounty.gov/SDSInter/bos/sop/1172054_112624.pdf'),
  ('b87bc7f4-a364-57d4-90ab-2e7b836d045d', 'e3261ebc-d803-58d5-9635-1162e5902146', '73d54c63-0f1e-42bd-ba1c-3ab329f4ceac', 'Anthony D. Angelica', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'file.lacounty.gov/SDSInter/bos/sop/103958_110999.pdf; lavote.gov/Documents/Election_Info/11032015_Candidates-Final.pdf'),
  ('dcdeeb09-282a-5c26-982d-620f442a416e', 'cfcdcd48-b858-5514-b450-ca03da398e14', '75bea327-1e8a-48d8-90a3-c79defdc8f67', 'Charles Luas', '2022-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'lavote.gov/Apps/CandidateList/Index?id=4300; odwd.org/members-of-the-board'),
  ('b4864727-233c-5749-a882-7921bffeced4', '4847d597-00ce-512c-81ec-ae870a17a265', 'e6fcbdc6-3d2e-49a0-b418-a09f8edd0604', 'Larry Taylor', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'transparentcalifornia.com/salaries/2014/san-gabriel-county-water-district; lavote.gov/Documents/Election_Info/11052013_final_list_of_qualified_candidates_to_appear_on_the_ballot.pdf'),
  ('218c4873-a909-5081-b7ad-256142f6857d', '24990936-8c2f-5509-9323-da2faa9ec400', '33ba7b1f-0b32-4354-a418-b7529c1360c9', 'Annette Sanchez', '2022-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'lavote.gov/documents/nov-4-2003-consolidated-elections-candidate-handbook.pdf; lavote.gov/Documents/Election_Info/11052013_final_list_of_qualified_candidates_whose_name_will_not_appear_on_the_ballot.'),
  ('03a243de-5f49-53a2-978b-bde3a4002b75', 'ace32b44-4311-567b-97ea-622d2c1498e9', '0edca80f-17e6-4aff-8887-fd65c5336450', 'Harris Mataalii', '2024-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'lavote.gov/documents/final-list-of-qualified-candidates-.pdf; smid.specialdistrict.org/files/af1605955/MINUTES-+12-09-19.pdf');

CREATE TEMP TABLE ca_0833_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0833_starts UNION SELECT politician_id FROM ca_0833_early
UNION SELECT politician_id FROM essentials.office_terms WHERE id IN ('17ecc1d6-686b-4f84-ab4d-3d96cf8ccf37', '95b0a9bc-4490-4ab3-990a-e54bc30d2b32', 'f3e458ad-e39c-4378-b306-c48393c77a2e', '38d1c319-3e05-45e8-b992-d07e0dc14a6c', '1443b62c-2087-45b5-a13e-650da1c92061')
UNION SELECT 'c712fbc2-a592-459b-bfbc-81a10b92f665'::uuid;

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0833_starts UNION ALL SELECT * FROM ca_0833_early) pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 197 THEN RAISE EXCEPTION 'CA_0833 P1: % of 197 terms are as planned', n; END IF;
  -- the seat is held by the same person, and no other row of theirs touches the first one we hold
  SELECT count(*) INTO n FROM ca_0833_early pl
   WHERE EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id AND e.politician_id = pl.politician_id AND e.id <> pl.term_id
                  AND (e.term_start IS NULL OR e.term_start < pl.cur_start) AND (e.term_end IS NULL OR e.term_end >= pl.cur_start - 60));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0833 P1: % people already have service just before the planned row', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.politicians p ON p.id = t.politician_id JOIN essentials.offices o ON o.id = t.office_id AND NOT o.is_vacant
   WHERE t.term_end IS NULL AND (t.id, t.office_id, p.full_name) IN (('17ecc1d6-686b-4f84-ab4d-3d96cf8ccf37'::uuid, '8bec4ff4-9de9-540d-8378-038242b5d8fd'::uuid, 'Vivian Malauulu'), ('95b0a9bc-4490-4ab3-990a-e54bc30d2b32'::uuid, 'ab8f96ef-8d67-5e01-95fe-2f0abe2cd50e'::uuid, 'Randy Levine'),
         ('f3e458ad-e39c-4378-b306-c48393c77a2e'::uuid, '25554450-2a42-4072-bfbd-b637fb4e1412'::uuid, 'Roberto Uranga'), ('38d1c319-3e05-45e8-b992-d07e0dc14a6c'::uuid, '60291908-0686-542f-b3c1-b2fe7e28d5ec'::uuid, 'Justin Mahramas'), ('1443b62c-2087-45b5-a13e-650da1c92061'::uuid, 'c46b164a-bec5-559a-9afc-2b7aac446af3'::uuid, 'John D. S. Allen'));
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0833 P1: % of 5 closing terms are as the header records', n; END IF;
END $$;

-- @incumbency-decision: gated — dates starts, adds past service, closes five terms and seats two newcomers; the guard compares every race row of all these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0833_people);


UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0833: start was ' || coalesce(pl.old_start::text || ' (' || pl.old_precision || ')', 'NULL') || '; ' || pl.evidence
  FROM ca_0833_starts pl WHERE t.id = pl.term_id;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, cur_start - 1, first_precision, how_started, 'term_expired',
       'CA_0833: ' || CASE WHEN first_start IS NULL THEN 'served before the next row, first day not found; ' ELSE '' END || evidence FROM ca_0833_early;

SELECT essentials.vacate_office('8bec4ff4-9de9-540d-8378-038242b5d8fd', '2026-12-15', 'CA_0833: formally resigned Monday 2026-12-14 (lbpost.com, LBCC Board of Trustees vacancy: how to apply)', 'resigned');
SELECT essentials.vacate_office('ab8f96ef-8d67-5e01-95fe-2f0abe2cd50e', '2026-11-19', 'CA_0833: died 2026-11-18 (lvmwd.gov, board agenda 2026-11-30)', 'died');

UPDATE essentials.office_terms SET term_end = '2026-12-14', how_ended = 'term_expired', source = source || ' | CA_0833: succeeded by Vivian Malauulu, inaugurated 2026-12-15 (longbeach.gov press release 2026-12-03; city officials page read 2026-12-29)' WHERE id = 'f3e458ad-e39c-4378-b306-c48393c77a2e';
SELECT essentials.seat_officeholder('25554450-2a42-4072-bfbd-b637fb4e1412', '661de009-8046-4beb-ba70-420a862e78e8', '2026-12-15', 'CA_0833: elected 2026-06-02; inaugurated 2026-12-15 (longbeach.gov press release 2026-12-03; city officials page read 2026-12-29)', 'elected', 'day');

UPDATE essentials.office_terms SET term_end = '2026-12-03', how_ended = 'term_expired', source = source || ' | CA_0833: succeeded by Al Austin, who won Division 3 on 2026-11-03 with 41.76% (results.lavote.gov/text-results/4348); legal term start, oath not read' WHERE id = '1443b62c-2087-45b5-a13e-650da1c92061';
SELECT essentials.seat_officeholder('c46b164a-bec5-559a-9afc-2b7aac446af3', 'c712fbc2-a592-459b-bfbc-81a10b92f665', '2026-12-04', 'CA_0833: won Division 3 on 2026-11-03 with 41.76% (results.lavote.gov/text-results/4348); legal term start, oath not read', 'elected', 'day');

UPDATE essentials.office_terms SET term_end = '2026-12-03', how_ended = 'term_expired',
       source = source || ' | CA_0833: the at-large seat ended 2026-12-04 with the change to trustee areas; not on the roster (altadenalibrary.org/board, read 2026-12-29)' WHERE id = '38d1c319-3e05-45e8-b992-d07e0dc14a6c';
UPDATE essentials.offices SET district_id = NULL, description = 'At-large seat that ended on 2026-12-04, when the Altadena Library District finished its change to five trustee areas. Kept for its history.'
 WHERE id = '60291908-0686-542f-b3c1-b2fe7e28d5ec' AND district_id = '79281e04-c7bc-5442-9e67-b37090acdeb1';
UPDATE essentials.districts SET num_officials = 1 WHERE id = '79281e04-c7bc-5442-9e67-b37090acdeb1' AND num_officials = 2;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0833_people;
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


-- P2: everything landed, and each seat has the holder and start we mean.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ca_0833_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 28 THEN RAISE EXCEPTION 'CA_0833 P2: % of 28 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0833_early pl JOIN essentials.office_terms e ON e.office_id = pl.office_id AND e.politician_id = pl.politician_id
     AND e.term_start IS NOT DISTINCT FROM pl.first_start AND e.term_end = pl.cur_start - 1 AND e.source LIKE 'CA_0833: %';
  IF n <> 169 THEN RAISE EXCEPTION 'CA_0833 P2: % of 169 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0833_starts UNION ALL SELECT * FROM ca_0833_early) pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 195 THEN RAISE EXCEPTION 'CA_0833 P2: % staying officers still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE (och.office_id, och.politician_id, och.term_start) IN (('25554450-2a42-4072-bfbd-b637fb4e1412'::uuid, '661de009-8046-4beb-ba70-420a862e78e8'::uuid, '2026-12-15'::date), ('c46b164a-bec5-559a-9afc-2b7aac446af3'::uuid, 'c712fbc2-a592-459b-bfbc-81a10b92f665'::uuid, '2026-12-04'::date));
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0833 P2: % of 2 newcomers hold their seat', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o WHERE (o.id, o.vacant_since::date) IN (('8bec4ff4-9de9-540d-8378-038242b5d8fd'::uuid, '2026-12-15'::date), ('ab8f96ef-8d67-5e01-95fe-2f0abe2cd50e'::uuid, '2026-11-19'::date)) AND o.is_vacant
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = o.id AND och.politician_id IS NOT NULL);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0833 P2: % of 2 seats are vacant', n; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts d ON d.id = '79281e04-c7bc-5442-9e67-b37090acdeb1' AND d.num_officials = 1 WHERE o.id = '60291908-0686-542f-b3c1-b2fe7e28d5ec' AND o.district_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0833 P2: the Altadena at-large seat is not retired'; END IF;
END $$;

COMMIT;
