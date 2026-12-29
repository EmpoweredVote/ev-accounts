BEGIN;

-- =============================================================================
-- CA_0834: 86 California K-12 school boards: when each member first took the seat they hold now
-- =============================================================================
-- Created 2026-12-29 with Chris Andrews. Steward slot CA_0834 (CA_ = Chris Andrews).
-- Why: "Since" on a profile = when the person first took the office they hold now (ruling, Chris, 2026-12-28; backend/src/lib/officeSince.ts).
--   Most of these rows started at the newest re-election, because no earlier service was stored.
-- 1. 66 terms with no start get one: Valerie García 2022-12-15, Trinidad Arredondo 2020-12-01, Alena Callimanis 2025-08-14, Thomas Tortez 2024-12-13, Jocelyn Vargas 2020-12-01, Kailee Watson 2022-12-13, Humberto Alvarez 2022-12-13, Tricia Pearce 2020-12-01, Linda Porras 2016-12-01, Michael Duran 2022-12-13, Andrew Cruz 2024-12-19, Shaun Smith 2025-09-08, James Na 2024-12-19, Sabrina Bazzo 2020-12-01, Shana Hazan 2022-12-05, Cody Petterson 2022-12-05, Richard Barrera 2008-12-08, Sharon Whitehurst-Payne 2016-02-23, Sherlett Hendy Newbill 2024-12-10, Dr. Rocio Rivas 2022-12-13, Scott Schmerelson 2015-07-01, Nick Melvoin 2017-07-06, Karla Griego 2024-12-10, Kelly Gonez 2017-07-06, Tanya Ortiz Franklin 2020-12-15, Alida Fisher 2023-01-01, Phil Kim 2024-08-23, Jaime Huling 2025-01-01, Matt Alexander 2021-01-04, Parag Gupta 2025-01-01, Supryia Ray 2025-01-01, Lisa Weissman-Ward 2022-03-11, José Magaña 2018-12-01, Carla Collins 2019-01-01, Brian Wheatley 2018-12-01, Nicole Gribstad 2024-12-01, Tara Jeane 2022-12-01, Jasjit Singh 2022-12-01, Jose M. Navarro 2024-12-01, April K. Ybarra 2024-12-01, Chinua Rhodes 2020-12-01, Taylor Kayatta 2022-12-01, Michael Benjamin 2024-12-01, Mike Chang 2022-12-14, Jennifer Shanoski 2022-12-14, Ana Vasudeo 2020-12-16, Ka'Dijah Brown 2018-12-01, Jennifer Corn 2024-12-18, Sharon Coco 2023-01-19, Larry Sweeney 2022-12-01, Dianne Jones 2022-12-01, Rinu Nair 2024-12-01, Vivek Prasad 2020-12-01, Laurie Lieberman 2010-12-01, Maria Leon-Vazquez 2000-01-01, Jon Kean 2016-12-01, Michelle Bailey 2017-05-01, Michael Hooper 2024-04-13, Alma Taylor-Pleasant 2022-01-01, Cherise Moore 2017-04-19, Joe Messina 2018-12-12, Erik Miller 2020-12-15, Juan Benitez 2018-07-16, Diana Craighead 2012-03-27, Linda Menges 2015-12-01, Armond Aghakhanian 2024-12-01. OLD VALUES: term_start NULL, start_precision 'unknown'.
-- 2. 12 starts corrected or made exact. OLD VALUES -> new:
--     John Cervantes (Chino Valley Unified School District): 2024-01-01 year -> 2024-12-19 day
--     Sonja Shaw (Chino Valley Unified School District): 2022-11-01 month -> 2022-12-15 day
--     Scott Harden (Pasadena Unified): 2024-12-01 month -> 2024-12-09 day
--     Patrice Marshall McKenzie (Pasadena Unified): 2022-12-01 month -> 2022-12-12 day
--     Russell Castañeda Calleros (Whittier Union High): 2022-12-01 month -> 2022-12-13 day
--     Uyen Wong (Arcadia Unified): 2026-01-01 year -> 2026-07-01 month
--     Jennifer Vargo (Arcadia Unified): 2024-01-01 year -> 2024-07-09 day
--     Ronald Trabanino (Garvey Elementary): 2022-12-01 month -> 2022-12-08 day
--     Maureen Masmela Chin (Garvey Elementary): 2024-12-01 month -> 2024-12-12 day
--     Maria Isabel López (Long Beach Unified): 2022-12-01 month -> 2022-12-20 day
--     Byung Cho (Redondo Beach Unified): 2023-03-01 month -> 2023-04-03 day
--     Hanh Archer (Redondo Beach Unified): 2025-03-01 month -> 2025-04-02 day
-- 3. 141 rows ADDED for unbroken service before the first term we held (which stays as it is; the new row ends the day before it):
--     Jennifer Smith (Santa Monica-Malibu Unified): from 2020-12-01 (month)
--     Jennifer Hall Lee (Pasadena Unified): from 2020-12-07 (day)
--     Tina Fredericks (Pasadena Unified): from 2020-12-07 (day)
--     Denzell Perry (Compton Unified): from 2022-07-01 (month)
--     Micah Ali (Compton Unified): from 2020-01-01 (year)
--     Sandra Moss (Compton Unified): from 2020-01-01 (year)
--     Satra Zurita (Compton Unified): from 2022-01-01 (year)
--     Yesenia Cuarenta (Paramount Unified): from 2018-12-01 (month)
--     Sonia Olmos (Paramount Unified): from 2018-12-10 (day)
--     Jaime Lopez (Whittier Union High): from 2020-12-01 (month)
--     Josefina E. Canchola (Whittier Union High): from 2023-07-18 (day)
--     Stephanie Serrano (Hacienda la Puente Unified): from 2020-12-01 (month)
--     Joe Magallanes (West Covina Unified): from 2020-12-01 (month)
--     Michael Flowers (West Covina Unified): from 2014-02-01 (month)
--     Rose Lopez (West Covina Unified): from 2018-12-01 (month)
--     Eileen Miranda Jimenez (West Covina Unified): from 2009-12-01 (month)
--     Juanita Cruz (West Covina Unified): from 2020-12-01 (month)
--     Liliana Magana (Montebello Unified): from 2020-12-01 (month)
--     Elizabeth Cabrera (Montebello Unified): from 2020-06-09 (day)
--     Marisol Madrigal Uribe (Montebello Unified): from 2018-12-01 (month)
--     Jennifer Gutierrez (Montebello Unified): from 2018-12-01 (month)
--     Amanda Stern (Beverly Hills Unified): from 2020-12-01 (month)
--     William Mayes (Acton-Agua Dulce Unified): from 2024-03-01 (month)
--     Jorge De Jesus (Acton-Agua Dulce Unified): from 2023-08-17 (day)
--     Ken Pfalzgraf (Acton-Agua Dulce Unified): from 2016-12-01 (month)
--     Brianna Taksony (Acton-Agua Dulce Unified): from 2021-06-01 (month)
--     Marisela Ruiz (Centinela Valley Union High): from 2016-02-01 (month)
--     Hugo Rojas (Centinela Valley Union High): from 2009-12-01 (month)
--     Gloria Ramos (Centinela Valley Union High): from 2007-12-01 (month)
--     Estefany A. Castañeda (Centinela Valley Union High): from 2018-12-01 (month)
--     John Curiel (Westside Union Elementary): from 2005-12-01 (month)
--     Christopher Grado (Westside Union Elementary): from 2019-06-01 (month)
--     Jennifer Navarro (Westside Union Elementary): from 2017-02-01 (month)
--     Joseph "Joe" Pincetich (Eastside Union Elementary): from 2015-12-01 (month)
--     Shelley Ryan (San Marino Unified): from 2013-12-01 (month)
--     C. Joseph Chang (San Marino Unified): from 2001-12-01 (month)
--     Francesca Gill (San Marino Unified): from 2022-12-01 (month)
--     Esther Mejia (El Rancho Unified): from 2020-01-01 (year)
--     Arlene Perez (El Rancho Unified): from 2020-12-01 (month)
--     Karissa Adams (South Pasadena Unified): from 2022-12-01 (month)
--     Shirley Yee (Arcadia Unified): from 2020-07-10 (day)
--     Leigh Chavez (Arcadia Unified): from 2017-07-11 (day)
--     Raymond Cheung (Arcadia Unified): from 2020-07-10 (day)
--     David Siegrist (El Monte City): from 2015-12-01 (month)
--     Jennifer Cobian (El Monte City): from 2015-01-01 (year)
--     Lisette Mendez Garcia (El Monte City): from 2018-12-01 (month)
--     Cesar Peralta (El Monte City): from 2024-04-22 (day)
--     Kathleen Cross (Glendale Unified): from 2022-01-01 (year)
--     Vicente Bravo (Hawthorne Elementary): from 2019-01-24 (day)
--     Eugene Krank (Hawthorne Elementary): from 2009-12-01 (month)
--     Luciano Aguilar (Hawthorne Elementary): from 2012-02-01 (day)
--     Jose J. Rodriguez (Downey Unified): from 2020-12-01 (month)
--     Giovanna Perez-Saab (Downey Unified): from 2018-12-11 (day)
--     Linda Salomon Saldaña (Downey Unified): from 2020-12-01 (month)
--     Nancy A. Swenson (Downey Unified): from 2005-01-01 (year)
--     D. Mark Morris (Downey Unified): from 1982-01-01 (year)
--     Erin Wilson (William S. Hart Union High): from 2023-07-01 (month)
--     Veronica Castillo (Valle Lindo Elementary): from 2015-12-01 (month)
--     Caroline Anderson (La Canada Unified): from 2020-12-01 (month)
--     Josh Epstein (La Canada Unified): from 2020-12-01 (month)
--     Dan Jeffries (La Canada Unified): from 2013-12-10 (day)
--     Dena Florez (Bassett Unified): from 2020-12-01 (month)
--     Patrice Stanzione (Bassett Unified): from 2018-12-01 (month)
--     Margaret Evans (Inglewood Unified): from 2015-01-01 (year)
--     Ernesto Castillo (Inglewood Unified): from 2022-12-01 (month)
--     Doug Otto (Long Beach Unified): from 2020-12-01 (month)
--     Bonnie J. Coronado (Lawndale Elementary): from 2018-12-01 (month)
--     Cathy Burris (Lawndale Elementary): from 2020-12-01 (month)
--     Ann M. Phillips (Lawndale Elementary): from 2018-12-01 (month)
--     Angela Cutbill (Las Virgenes Unified): from 2013-12-01 (month)
--     Dallas Lawrence (Las Virgenes Unified): from 2013-12-01 (month)
--     Keith Giles (Lancaster Elementary): from 2015-12-01 (month)
--     Greg Tepe (Lancaster Elementary): from 2015-12-01 (month)
--     Dieema A. Wheaton (El Segundo Unified): from 2020-12-01 (month)
--     Tracey I. Miller-Zarneke (El Segundo Unified): from 2018-12-01 (month)
--     Raymur Flinn (Redondo Beach Unified): from 2019-04-23 (day)
--     Dan Elder (Redondo Beach Unified): from 2021-04-27 (day)
--     Rachel Silverman Nemeth (Redondo Beach Unified): from 2021-04-27 (day)
--     Gary Hardie Jr. (Lynwood Unified): from 2014-01-01 (year)
--     Julian Del Real-Calleros (Lynwood Unified): from 2021-01-01 (year)
--     Alma Carina Castro (Lynwood Unified): from 2020-12-01 (month)
--     Maria G. Lopez (Lynwood Unified): from 2003-01-01 (year)
--     Alfonso Morales (Lynwood Unified): from 2005-01-01 (year)
--     Angeles Gonzalez (Lennox): from 2018-12-01 (month)
--     Ami Gandhi (Palos Verdes Peninsula Unified): from 2021-05-17 (day)
--     Shelley Weinstein (Sulphur Springs Union): from 2015-12-01 (month)
--     Denis DeFigueiredo (Sulphur Springs Union): from 2015-12-01 (month)
--     Paola Jellings (Sulphur Springs Union): from 2020-06-17 (day)
--     Ken Chase (Sulphur Springs Union): from 2018-12-01 (month)
--     Lori MacDonald (Sulphur Springs Union): from 2018-12-01 (month)
--     Adam Carranza (Mountain View Elementary): from 2009-12-01 (month)
--     Cindy Wu (Mountain View Elementary): from 2018-12-01 (month)
--     Veronica Sifuentes (Mountain View Elementary): from 2013-12-01 (month)
--     Christian Diaz (Mountain View Elementary): from 2015-12-01 (month)
--     Jacqueline Saldaña (Mountain View Elementary): from 2015-12-01 (month)
--     Ernesto Smith (Newhall): from 2018-12-01 (month)
--     Isaiah Talley (Newhall): from 2016-09-06 (day)
--     Suzan Solomon (Newhall): from 2015-12-01 (month)
--     Sue Maulucci (Covina-Valley Unified): from 2020-12-01 (month)
--     Rachael Robles (Covina-Valley Unified): from 2018-12-01 (month)
--     Maria Cruz (Covina-Valley Unified): from 2020-12-01 (month)
--     Maria Caceres (Covina-Valley Unified): from 2020-12-01 (month)
--     Manuel Cantu (Little Lake City Elementary): from 2020-12-01 (month)
--     Arturo Jimenez (Pomona Unified): from 2020-12-01 (month)
--     Roberta A. Perlman (Pomona Unified): from 2018-12-01 (month)
--     Cathey Graves (Manhattan Beach Unified): from 2020-12-01 (month)
--     Layla Abou-Taleb (Walnut Valley Unified): from 2017-01-01 (month)
--     Yi "Tony" Torng (Walnut Valley Unified): from 2013-12-01 (month)
--     Cynthia M. Ruiz (Walnut Valley Unified): from 2001-01-01 (year)
--     Helen M. Hall (Walnut Valley Unified): from 1985-01-01 (year)
--     Larry Redinger (Walnut Valley Unified): from 1989-01-01 (year)
--     Nancy Smith (Palmdale Elementary): from 2013-12-01 (month)
--     Ralph Velador (Palmdale Elementary): from 2017-02-03 (day)
--     Simone Zulu Diol (Palmdale Elementary): from 2018-12-01 (month)
--     John Quintanilla (Rosemead Elementary): from 2013-12-01 (month)
--     Diane Benitez (Rosemead Elementary): from 2018-12-01 (month)
--     Nancy Armenta (Rosemead Elementary): from 2015-12-01 (month)
--     Veronica Pena (Rosemead Elementary): from 2017-12-01 (month)
--     Emilio Sosa (Los Nietos): from 2020-12-01 (month)
--     Edith Marcel (Los Nietos): from 2020-12-01 (month)
--     Cheryl A. Shellhart (San Gabriel Unified): from 2015-12-08 (day)
--     Rochelle Kate Haas (San Gabriel Unified): from 2018-12-01 (month)
--     Soo Yoo (ABC Unified): from 2017-12-01 (month)
--     Ernie Nishii (ABC Unified): from 2017-12-01 (month)
--     Olga Rios (ABC Unified): from 2017-12-01 (month)
--     Francisco Noyola (ABC Unified): from 2023-07-01 (day)
--     Laura Pearson (Castaic Union): from 2018-12-01 (month)
--     Fred Malcomb (Castaic Union): from 2018-12-01 (month)
--     Vincent Titiriga (Castaic Union): from 2023-06-08 (day)
--     Mayreen Burk (Castaic Union): from 2018-12-01 (month)
--     Elias Alvarado (South Whittier Elementary): from 2020-12-15 (day)
--     Jan Baird (South Whittier Elementary): from 2020-12-15 (day)
--     Caro Jauregui (East Whittier City Elementary): from 2020-12-01 (month)
--     Carlos Aparicio (East Whittier City Elementary): from 2020-12-01 (month)
--     Elizabeth Leon (East Whittier City Elementary): from 2020-12-01 (month)
--     Wendy Carrera (East Whittier City Elementary): from 2020-12-01 (month)
--     Agnes P. Gonzalez (Rowland Unified): from 2021-03-01 (day)
--     Erik Venegas (Rowland Unified): from 2020-12-01 (month)
--     Katherine Cooper (Saugus Union): from 2020-12-01 (month)
--     Matthew Watson (Saugus Union): from 2020-12-01 (month)
--     Christopher Trunkey (Saugus Union): from 2016-12-01 (month)
-- 4. 14 rows ADDED with NO start ('unknown'): these people served before the date we held, and no source gives their first day, so the profile
--    says nothing instead of a re-election date: Nohemi Ramirez, Steve DeMarzio, Elizabeth "Beth" Rivas, Neil Goldman, Roger Bañuelos, Michelle Legaspi, Nelson Martinez, Jennifer Cole, Cristina Chiappe, Rudy Martinez, Patricia Edwards, Adim Morales, Angela Fajardo, Ronald Esquivel.
-- 5. 9 seats that changed hands. OLD VALUES: each outgoing term had term_end NULL and how_ended NULL (term ids in ca_0834_turn). 7 new people are created; Lynwood's two were already here as candidates.
--     Berkeley Unified School District, Director: Ana Vasudeo -> Beatriz Leyva-Cutler, 2026-08-19 (appointed)
--     Berkeley Unified School District, Director: Mike Chang -> Sandy Park, 2026-12-11 (elected)
--     San Jose Unified School District, Board Member (Trustee Area 4): Brian Wheatley -> Mary J. Grunthaner, 2026-12-11 (elected)
--     Desert Sands Unified School District, Board Member (Area 2): Humberto Alvarez -> Gail Troncoso, 2026-12-11 (elected)
--     Chino Valley Unified School District, Board Member (Trustee Area 3): Sonja Shaw -> Frank E. Gerdine, 2026-12-11 (elected)
--     Chino Valley Unified School District, Board Member (Trustee Area 4): Shaun Smith -> Meagan Lichthart, 2026-12-11 (elected)
--     San Diego Unified School District, Board Member (District C): Cody Petterson -> Hayden Gore, 2026-12-07 (elected)
--     Lynwood Unified, Board Member: Alfonso Morales -> Alma Ruby Andrade, 2026-12-18 (elected)
--     Lynwood Unified, Board Member: Julian Del Real-Calleros -> Martina Rodriguez, 2026-12-18 (elected)
-- 6. 14 at-large seats that ended 2026-12-11 when the board changed to trustee areas. The terms close 2026-12-10 and the seats are detached. OLD VALUES:
--    term_end NULL, how_ended NULL, and offices.district_id as in ca_0834_close. districts.num_officials 5 -> 2 on 326c8a25-a126-4786-a260-dabab62f799e (Montebello) and
--    1b42ce1d-8c8b-4d43-872a-8553750e42d9 (Acton-Agua Dulce), which each keep two at-large members.
--     Acton-Agua Dulce Unified: Ken Pfalzgraf (redistricted)
--     Acton-Agua Dulce Unified: William Mayes (term_expired)
--     Keppel Union Elementary: Alma Rodriguez (redistricted)
--     Keppel Union Elementary: Andrew Ramirez (term_expired)
--     Keppel Union Elementary: Blanca Nava (redistricted)
--     Montebello Unified: Carlos Cerdan (redistricted)
--     Montebello Unified: Jennifer Gutierrez (redistricted)
--     Montebello Unified: Marisol Madrigal Uribe (term_expired)
--     Palmdale Elementary: Nancy Smith (defeated)
--     Palmdale Elementary: Ralph Velador (redistricted)
--     Palmdale Elementary: Simone Zulu Diol (defeated)
--     Paramount Unified: Alicia Anderson (term_expired)
--     Paramount Unified: Sonia Olmos (redistricted)
--     Paramount Unified: Yesenia Cuarenta (redistricted)
-- 7. 123 earlier rows of people CA_0156 / CA_0159 could not trace, kept with a guessed end date and no start. The sitting member was already in the seat then,
--    so the guessed end moves to the day before that member's first day. OLD term_end values are in ca_0834_fend.
-- 8. 14 more such rows: the sitting member's first day is not known, so the row moves, dates unchanged, to a new detached seat that keeps it. OLD office_id in ca_0834_fmove.
-- 9. Two real former members on the wrong seat of the same at-large board: Noah Margo (Beverly Hills) and Jennifer Cochran (Manhattan Beach).
--    OLD office_id in ca_0834_real.
-- Known exceptions: Amie Stewart and Brad Crihfield (Bellflower) and Norma Amezcua (Norwalk-La Mirada) keep a 2022 at-large term on an area seat, so
--    their "Since" shows 2022. Moving those rows would change the incumbent mark on their 2026 races.
-- Rule: at-large to a numbered seat, or a new seat number, is a new seat, dated from the change (as CC_0143, CA_0830, CA_0832).
-- Not established: see "not_established" in backend/data/office-since/2026-12-29-ca-school-boards-check.json.
--
-- ROLLBACK: delete the terms whose source starts 'CA_0834: '; set term_start / start_precision back from ca_0834_starts; for ca_0834_turn and ca_0834_close set term_end and
--   how_ended to NULL and restore district_id; restore num_officials 5; for ca_0834_fend restore term_end; for ca_0834_fmove and ca_0834_real restore office_id, then delete
--   the 14 offices whose description starts 'CA_0834: '; delete the 7 new politicians (is_new in ca_0834_turn); cut every source at ' | CA_0834'.
-- NOT RE-RUNNABLE by design: P1 refuses once the rows have moved.
-- STATUS: see the PR; applied by hand with npm run db:apply-public.
-- @profile-decision: follow-up — Beatriz Leyva-Cutler (Berkeley Unified School District), Sandy Park (Berkeley Unified School District), Mary J. Grunthaner (San Jose Unified School District), Gail Troncoso (Desert Sands Unified School District), Frank E. Gerdine (Chino Valley Unified School District), Meagan Lichthart (Chino Valley Unified School District), Hayden Gore (San Diego Unified School District), Alma Ruby Andrade (Lynwood Unified), Martina Rodriguez (Lynwood Unified)
-- =============================================================================

CREATE TEMP TABLE ca_0834_starts (office_id uuid, politician_id uuid, term_id uuid, full_name text, old_start date, old_precision text, old_end date,
  new_start date, new_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0834_starts VALUES
  ('2de364fc-e345-48fe-9aa2-f54ab8f9b485', '1280541b-a136-4e31-86ea-17976e201833', '6a01cc9e-ff14-4df1-a3f5-54692980cfa7', 'Valerie García', NULL, 'unknown', NULL, '2022-12-15', 'day', 'elected', 'yahoo.com/news/five-faces-sworn-coachella-valley-183750919.html; yahoo.com/news/politics/articles/want-run-school-board-coachella-185932548.html'),
  ('cd882bab-c152-4a3b-9cd7-62fd06a94386', '4ca4150d-e69c-4e82-900e-57220c37d7ae', '2d7b882a-2664-41cd-9fe0-6ddb6e393802', 'Trinidad Arredondo', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'yahoo.com/news/election-results-coachella-valley-unified-130144165.html; riversiderecord.org/cvusd-swears-in-trustees-following-delayed-election/'),
  ('3d189882-76cb-41ff-a1de-35c71a8883c9', 'ea334ce1-68cb-4bf8-8b9d-d821aeb0e75b', '9b4fb280-87fe-49cd-8508-cdbf48440161', 'Alena Callimanis', NULL, 'unknown', NULL, '2025-08-14', 'day', 'appointed', 'riversiderecord.org/cvusd-board-selects-alena-callimanis-to-fill-vacant-trustee-area-2-seat/; yahoo.com/news/politics/articles/want-run-school-board-coachella-185932548.html'),
  ('76bec74b-7146-4cdf-8c9a-8a765d739100', '649fbabe-eda0-4b05-a651-e39268b928a7', 'b6dfdb20-0ddc-4676-b8ce-8d48a3d98609', 'Thomas Tortez', NULL, 'unknown', NULL, '2024-12-13', 'day', 'elected', 'yahoo.com/news/coachella-valley-school-boards-reorganize-221623469.html'),
  ('3dbed570-75a3-4221-8f99-1aaa2f8dae97', 'cc308e9e-d302-4d67-b3b3-6f3fa8dae8db', '54eacd47-31f9-4efc-a81c-96c468976134', 'Jocelyn Vargas', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'yahoo.com/news/election-results-coachella-valley-unified-130144165.html; riversiderecord.org/cvusd-swears-in-trustees-following-delayed-election/'),
  ('d55b0a63-9652-460d-8dd5-b3460de769d0', '2589df6a-1fa4-4d4d-9d61-e0b7d37c42e4', '68d7cf6b-3918-4d4b-9852-dd32b65b99b4', 'Kailee Watson', NULL, 'unknown', NULL, '2022-12-13', 'day', 'elected', 'yahoo.com/news/five-faces-sworn-coachella-valley-183750919.html; yahoo.com/news/elections-2022-three-seats-grabs-211739745.html'),
  ('cd4a957e-078e-46a8-99fb-416c99694745', 'd0c29a3a-e8ed-43f3-8c61-af527f4e1838', '74176e34-e7a8-4cb7-9035-258e3008b52e', 'Humberto Alvarez', NULL, 'unknown', NULL, '2022-12-13', 'day', 'elected', 'yahoo.com/news/five-faces-sworn-coachella-valley-183750919.html; dsusd.us/about_dsusd/board_of_education/board_members'),
  ('e83a5275-1ee4-426c-afc1-25847c313677', '8d749ca0-9347-493f-b11c-5c63839c51c0', '91d7973b-1635-4e88-8f8b-588866fd48f5', 'Tricia Pearce', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'kennys.substack.com/p/recalling-the-desert-sands-school; dsusd.us/about_dsusd/board_of_education/board_members'),
  ('3ffea180-a4f3-4bd4-b9d8-d388ac0b00c3', '09bc7941-af71-46fd-b00d-532dca925615', '8d4fc734-35ab-45d5-bd56-87e32d00273a', 'Linda Porras', NULL, 'unknown', NULL, '2016-12-01', 'month', 'elected', 'ballotpedia.org/Linda_Porras; transparentcalifornia.com/salaries/2017/school-districts-riverside-desert-sands-unified/linda-denise-porras'),
  ('f34f28da-5105-4ef3-a21d-e212d89ff5e5', '742d9b54-3b5b-41cc-a829-5475ced070a4', '4a0d8ac5-dc8e-4245-9e06-a37e16cb9d3e', 'Michael Duran', NULL, 'unknown', NULL, '2022-12-13', 'day', 'elected', 'yahoo.com/news/five-faces-sworn-coachella-valley-183750919.html; dsusd.us/about_dsusd/board_of_education/board_members'),
  ('fb1fff2e-bfa4-53db-b9bb-ad7132de3fc9', '5c6d7649-d5ff-56a6-b197-7e408513725b', '07cefcf3-df67-46d5-b1ca-8615076aaa57', 'Andrew Cruz', NULL, 'unknown', NULL, '2024-12-19', 'day', 'elected', 'files.smartsites.parentsquare.com/7144/12-19-24_minutes.pdf; championnewspapers.com/news/article_9001b80c-8b67-11ec-9beb-83a231a65c43.html'),
  ('aa7fe2be-adc7-5066-a3d2-1f4273a8a35b', '443b36be-c877-561b-9128-e8406050297a', '0096382d-02d1-446f-bf6e-130a62bba347', 'Shaun Smith', NULL, 'unknown', NULL, '2025-09-08', 'day', 'appointed', 'files.smartsites.parentsquare.com/7144/09-08-25_minutes.pdf; chino.k12.ca.us/224396_2'),
  ('c94da716-3c9d-58a3-90b1-a35cad7ff3c1', '643448b9-804f-58d5-9bc8-aa5c3576d3c1', 'cb5311e4-8331-415a-93e0-f3f253ca0fdd', 'James Na', NULL, 'unknown', NULL, '2024-12-19', 'day', 'elected', 'files.smartsites.parentsquare.com/7144/12-19-24_minutes.pdf; championnewspapers.com/news/article_9001b80c-8b67-11ec-9beb-83a231a65c43.html'),
  ('f8e15e21-1eb1-49d4-b71c-9fe6d7a94ba7', '5b4fb4cc-a3ce-4f4f-95a5-47ebed1066b4', 'b25e4458-9eab-4d1b-8712-273d44374c80', 'Sabrina Bazzo', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'sandiegounified.org/about/board_of_education/overview/sabrina_bazzo; ballotpedia.org/Sabrina_Bazzo'),
  ('6f17e549-1efe-4a49-a205-2eaec9f38690', 'aef5973c-3d58-407a-82d2-8fa7a81fd5d1', '525b649d-2190-4893-a99b-b6c94c31633b', 'Shana Hazan', NULL, 'unknown', NULL, '2022-12-05', 'day', 'elected', 'sandiegounified.org/about/newscenter/all_news/news_release_san_diego_unified_new_trustees; sandiegounified.org/about/newscenter/all_news/s_d_unified_swearing_in_two_members'),
  ('6a982003-e3f1-4cfc-9eaa-122197e0e444', 'c7eb0f8d-c993-4da8-96aa-54295cf9c74a', '4a875c29-067e-45a0-a325-091496a265a3', 'Cody Petterson', NULL, 'unknown', NULL, '2022-12-05', 'day', 'elected', 'sandiegounified.org/about/newscenter/all_news/news_release_san_diego_unified_new_trustees; sandiegounified.org/about/newscenter/all_news/s_d_unified_swearing_in_two_members'),
  ('0e23af02-091e-4998-9744-e358b491d61c', 'b04e1f2d-d1a4-43de-80db-bdc29dadfaeb', 'fdb8a466-1e17-4019-af69-a27dc355cf24', 'Richard Barrera', NULL, 'unknown', NULL, '2008-12-08', 'day', 'elected', 'kpbs.org/news/2008/12/08/sd-unifieds-two-new-trustees-call-for-change; sandiegounified.org/about/board_of_education/overview/richard_barrera'),
  ('b1d0ec69-9e97-43ac-a8f2-342a21bd4432', '38b39805-3e0b-40ed-bc04-d79d4235f919', '52d518c9-a9c7-4275-813e-cffadcde3d89', 'Sharon Whitehurst-Payne', NULL, 'unknown', NULL, '2016-02-23', 'day', 'appointed', 'kpbs.org/news/midday-edition/2016/02/24/retired-educator-chosen-to-fill-san-diego-unified; sandiegounified.org/about/board_of_education'),
  ('e5149287-3a00-4baf-9fda-caa510286ccb', 'ba2fffa5-6ff1-4aae-b9ee-592e09ee86f0', '6ecebebf-a772-438c-a999-8c99f2bad7f7', 'Sherlett Hendy Newbill', NULL, 'unknown', NULL, '2024-12-10', 'day', 'elected', 'laist.com/news/education/lausd-board-former-principal-incumbent-schmerelson-elected; laist.com/news/education/longtime-dorsey-high-educator-sherlett-hendy-newbill-elected-to-lausd-board'),
  ('fdd29e7d-22c7-4688-90fd-991cd495ed77', 'aefa83dc-6bd7-49fd-a759-2187a94ac0db', '716cce5e-64b2-45f3-b1da-8616c03d623e', 'Dr. Rocio Rivas', NULL, 'unknown', NULL, '2022-12-13', 'day', 'elected', 'fightbacknews.org/2022/12/16/victory-public-education-dr-rocio-rivas-wins-la-school-board-seat; laist.com/news/politics/voter-guides/2026-election-california-primary-la-live-results-lausd-board-districts-2-4-6'),
  ('58b3cdff-2c9d-4c3f-9a9a-b7d021e22b39', 'fcafc695-2a41-41c0-831d-da28c5bf3c9e', '335c0db8-b5b7-46bc-9a20-9699126d137a', 'Scott Schmerelson', NULL, 'unknown', NULL, '2015-07-01', 'day', 'elected', 'laschoolreport.com/?p=35427; mynewsla.com/?p=17556'),
  ('57cf6779-5e8e-4949-b240-b0f5cb7a0233', '72828ba8-a748-4a81-80ff-774464e42640', '5beb2156-19d5-4bcb-8fe2-6ef0a8f508b2', 'Nick Melvoin', NULL, 'unknown', NULL, '2017-07-06', 'day', 'elected', 'patch.com/california/pacificpalisades/pro-charter-era-begins-new-lausd-board; mynewsla.com/?p=59652'),
  ('1a9c8e2b-7492-46a3-8f0f-cf2d5a5dfbd0', '228a28d7-4057-4d08-aa65-c7a2f1b0f38e', '7d2f7d92-1169-4e2a-ba00-edd1ed81fdfe', 'Karla Griego', NULL, 'unknown', NULL, '2024-12-10', 'day', 'elected', 'laist.com/news/education/lausd-board-former-principal-incumbent-schmerelson-elected'),
  ('53f13370-deee-4b25-86d6-4d5a6971e72a', '48f9dd33-0c21-4c49-a128-90dc8736bcef', 'ee38dce9-eee3-4032-ba2a-f9e50bbf92f2', 'Kelly Gonez', NULL, 'unknown', NULL, '2017-07-06', 'day', 'elected', 'patch.com/california/pacificpalisades/pro-charter-era-begins-new-lausd-board; laist.com/news/politics/voter-guides/2026-election-california-primary-la-live-results-lausd-board-districts-2-4-6'),
  ('10b0abb0-3d87-44a1-92f1-86b0ab3fdbb7', '8bb33070-9af9-4aae-a5af-337414a35f0a', '952d0246-74a3-4afd-ab81-57016d7cd9e6', 'Tanya Ortiz Franklin', NULL, 'unknown', NULL, '2020-12-15', 'day', 'elected', 'laist.com/latest/post/20201215/lausd-new-board-member-tanya-ortiz-franklin-swearing-in; laist.com/news/education/lausd-board-former-principal-incumbent-schmerelson-elected'),
  ('f9de37f9-6cd1-45b0-a3c9-ad24ebd89eee', 'ab26f9f3-3cc1-43d3-b40a-717667af2284', 'e2b57efc-ffe6-461d-8650-5262ac7ec735', 'Alida Fisher', NULL, 'unknown', NULL, '2023-01-01', 'month', 'elected', 'sfusd.edu/about-sfusd/board-education/commissioner-alida-fisher; missionlocal.org/2026/11/san-francisco-school-board-race-final-results/'),
  ('391a784c-f045-460d-ac99-40f5599eeabd', 'df88c679-1a6c-4ecf-8b55-3b6a59f01686', '176637a6-a591-43e9-8133-82413fe02e2b', 'Phil Kim', NULL, 'unknown', NULL, '2024-08-23', 'day', 'appointed', 'sf.gov/news--san-francisco-school-board-president-lainie-motamedi-steps-down-mayor-breed-appoints-phil-kim; sfusd.edu/about-sfusd/board-education/commissioner-phil-kim'),
  ('3438f6ca-12a7-4ed9-b98e-21d150b904ae', '6ef8e4aa-1262-4461-9124-93ef2aa34dc5', '79ec997c-91d5-45cc-b560-9cd1ee4311c1', 'Jaime Huling', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'potreroview.net/new-san-francisco-school-members-join-board/; sfusd.edu/about-sfusd/sfusd-news/press-releases/2024-12-04-sfusd-bond-measure-passes-voters-elect-three-new-sf-board-edu'),
  ('4ca61c0b-8a9a-46df-b18c-2b9f251d53b0', 'f7d1b584-8c95-4e68-bedb-6f1b3fabab87', '1d3fe159-a3ba-4a50-aa38-becccf29b2c3', 'Matt Alexander', NULL, 'unknown', NULL, '2021-01-04', 'day', 'elected', 'sfusd.edu/about/news/four-commissioners-sworn-sf-board-education'),
  ('806fa2f7-8a03-43b8-a5ad-8eeff938831d', '8ca7781e-b688-4979-870d-80e36e21169f', '30923b94-cf26-44f3-b954-73aac9c2e9eb', 'Parag Gupta', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'potreroview.net/new-san-francisco-school-members-join-board/; sfusd.edu/about-sfusd/sfusd-news/press-releases/2024-12-04-sfusd-bond-measure-passes-voters-elect-three-new-sf-board-edu'),
  ('d3e1e1a4-7f28-49b4-9cd7-e68e8e958118', '61965a0c-e156-4a4a-bd4e-229ea6a15bf2', '4db12019-8dfa-4adf-81c7-7907e3fb2ced', 'Supryia Ray', NULL, 'unknown', NULL, '2025-01-01', 'month', 'elected', 'potreroview.net/new-san-francisco-school-members-join-board/; sfusd.edu/about-sfusd/sfusd-news/press-releases/2024-12-04-sfusd-bond-measure-passes-voters-elect-three-new-sf-board-edu'),
  ('2bdf5677-ac5b-4566-8cc5-f88910044286', '948dd349-1f56-4b65-bc1d-4a7affc05051', 'db107328-1989-4c03-8184-8e99a6ccdd2b', 'Lisa Weissman-Ward', NULL, 'unknown', NULL, '2022-03-11', 'day', 'appointed', 'kqed.org/news/11907806/mayor-breed-appoints-3-sfusd-parents-to-fill-school-board-seats-vacated-after-historic-recall; sfusd.edu/about-sfusd/board-education/commissioner-lisa-weissman-ward'),
  ('23389441-0bd6-4452-9d9a-4eab2a325c63', 'c9f8a071-65a0-410c-9d30-42c009bd357f', '19174f3d-9831-4f7c-b875-73c1c024f511', 'José Magaña', NULL, 'unknown', NULL, '2018-12-01', 'month', 'elected', 'sanjosespotlight.com/election-2022-san-jose-school-district-board-races-campaigns-taking-shape-east-side-esuhsd-alum-roc; localnewsmatters.org/2026/03/27/san-jose-unified-board-approves-closure-of-five-elementary-schools-in-divided-vote/'),
  ('3a27042e-01d5-43b1-8448-8acc258d297c', '42d0f92c-1259-4e41-a579-38b70bcf5c5b', 'f33b7484-2455-4f4c-9c49-c1df725eb63b', 'Carla Collins', NULL, 'unknown', NULL, '2019-01-01', 'month', 'appointed', 'sanjoseinside.com/the-fly/12-contenders-vie-for-pam-foleys-vacated-san-jose-unified-seat; ballotpedia.org/Carla_Collins'),
  ('768fe8f2-0fca-4152-8f79-a5e22e5b967b', '296eeaa7-23a2-40f4-b029-ac64c3918723', 'be8560d2-cf9d-4789-8d20-d576af9a06e1', 'Brian Wheatley', NULL, 'unknown', NULL, '2018-12-01', 'month', 'elected', 'ballotpedia.org/Brian_Wheatley; ballotpedia.org/San_Jose_Unified_School_District,_California,_elections'),
  ('8289a842-9633-4047-9d8b-3c138b1eb583', '9e68823c-74bd-4ce9-90e5-4eb11f4d85ad', '88e8322a-f6ad-485a-b2d7-972d6d7eaf2c', 'Nicole Gribstad', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'ballotpedia.org/Nicole_Gribstad; thechargeraccount.com/post/reign-of-gribstad'),
  ('3ff6024a-f256-4036-990d-bd62f6daf193', '202e13fa-a2de-45f8-9fd2-8d0fd21bbd79', '5ad3127a-f825-431f-95a3-3add5c4ed314', 'Tara Jeane', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'ballotpedia.org/Sacramento_City_Unified_School_District,_California,_elections; capradio.org/articles/2026/09/22/unopposed-meet-the-scusd-trustees-returning-to-office/'),
  ('4794c52a-0679-4c1a-9091-7b5008c31df0', '4b876240-6925-48b9-a090-6ad2cded90df', 'd20c1984-469e-4386-9f70-726f4ace23ae', 'Jasjit Singh', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'ballotpedia.org/Sacramento_City_Unified_School_District,_California,_elections; capradio.org/articles/2026/09/22/unopposed-meet-the-scusd-trustees-returning-to-office/'),
  ('c3b6015c-1156-4783-ba54-ea09af24574e', 'bd4b42d0-b6d7-4b46-ac46-9b22e6ae3f3e', '782190ba-3707-4f68-93a6-7765b22606a7', 'Jose M. Navarro', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'ballotpedia.org/Jose_Navarro; ballotpedia.org/Sacramento_City_Unified_School_District,_California,_elections'),
  ('6d0b54bf-9f14-4fbc-9fb5-0e33617209d7', '816e1e40-6d80-4736-acfd-4e540d25e81c', '16435cfa-bb6b-4ec7-8957-7f9e51336924', 'April K. Ybarra', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'ballotpedia.org/April_Ybarra; sacobserver.com/2024/11/kevin-mccarty-continues-to-lead-dr-flo-cofer-in-sac-mayoral-race/'),
  ('9c9c5b38-9ead-41ff-b29d-57c480d75241', '91afe003-a2e7-42b2-9803-a86ea9919587', '1a3584fa-ef61-475f-a252-39d35c6973a8', 'Chinua Rhodes', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'ballotpedia.org/Chinua_Rhodes; engagesac.org/blog-civic-engagement/2021/11/2/iypd6aoapg1wzxs7v9k6pk41a6pymb'),
  ('b33fac31-b506-4c3c-91d3-a0475d5936e1', '86af4aa5-ff19-47ea-95d3-1ee05edea659', '20965bba-b11a-41c0-926d-12d709dbd97a', 'Taylor Kayatta', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'ballotpedia.org/Sacramento_City_Unified_School_District,_California,_elections; capradio.org/articles/2026/09/22/unopposed-meet-the-scusd-trustees-returning-to-office/'),
  ('9f6ac122-e56c-419d-893c-29d0c256e1c0', '0ab7bc87-a731-4ef1-8840-16be768a52e0', '2a9e5b60-3c44-458a-bea7-cd23f7d792e6', 'Michael Benjamin', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'ballotpedia.org/Sacramento_City_Unified_School_District,_California,_elections; capradio.org/articles/2026/10/12/what-californias-history-of-receivership-tells-us-about-sac-city-unified/'),
  ('94f99d68-90cf-4492-ac80-bd37da2ba080', '9c031e03-97ef-4e95-a431-ba0a998216aa', '2c4edd9d-4586-488e-823e-5232908d0f22', 'Mike Chang', NULL, 'unknown', NULL, '2022-12-14', 'day', 'elected', 'berkeleyhighjacket.com/2023/news/school-board-new-multilingual-curriculum-budget-summary; berkeleyside.org/2022/11/22/berkeley-school-board-union-candidates-sweep-race'),
  ('2d53ef8c-7d21-44fd-b673-f40c67d2cf02', '349b00a0-29e9-463e-9277-b651ac2e1678', '247b8e3f-bb4c-468a-a1b3-8393fd472d94', 'Jennifer Shanoski', NULL, 'unknown', NULL, '2022-12-14', 'day', 'elected', 'berkeleyhighjacket.com/2023/news/school-board-new-multilingual-curriculum-budget-summary; berkeleyside.org/2022/11/22/berkeley-school-board-union-candidates-sweep-race'),
  ('bbf7a911-83f9-4777-885e-c5e45e416970', 'af0ff33b-75ce-4d02-892d-a0b262cf0478', '27fbe38c-356a-46c5-a3ff-f867843c20b1', 'Ana Vasudeo', NULL, 'unknown', NULL, '2020-12-16', 'day', 'elected', 'berkeleyhighjacket.com/2021/news/babitt-and-vasudeo-sworn-in-as-new-busd-school-board-directors; berkeleyhighjacket.com/2026/news/new-school-board-representative-beatriz-leyvacutler'),
  ('67e652ff-10c0-431c-a2e6-e0ba0777fa35', '703b71c5-8014-4ace-8116-1c15bcde675f', '0249ee8c-43ad-4565-a86a-978f66e8e1a6', 'Ka''Dijah Brown', NULL, 'unknown', NULL, '2018-12-01', 'month', 'elected', 'acgov.org/board/bos_calendar/documents/DocsAgendaReg_02_05_19/PROCLAMATIONS_COMMENDATIONS/Supervisor%20Carson_275583.pdf; berkeleyhighjacket.com/2019/news/school-board-profile-kadijah-brown/'),
  ('76b15e16-30d1-4466-adfe-96b40cb5c390', 'bf763a45-cf7a-4c6c-b75a-068edf41e64b', 'bfbf90fe-d69a-48e8-9675-c7b6acd98035', 'Jennifer Corn', NULL, 'unknown', NULL, '2024-12-18', 'day', 'elected', 'berkeleyhighjacket.com/2025/news/school-board-december-18'),
  ('dbd6207f-b5d1-469e-82ce-5e7ce4a6264a', 'cff2ea49-6906-428e-b34f-d4082c5a68d1', '93f631e0-e333-4d26-84be-039bd16cbc9b', 'Sharon Coco', NULL, 'unknown', NULL, '2023-01-19', 'day', 'appointed', 'fremontunified.org/news/board-meeting-highlights-january-19-2023-special-selection-of-area-1-trustee-provisional-appoint; ihsvoice.com/2023/02/27/board-of-education-seats-sharon-coco-in-special-appointment/'),
  ('5415b91d-a92e-484f-a086-c4bf77f6ae4a', 'd2d867ac-746e-44bc-b93b-022fe0d28718', '6e41bcf3-d59e-4e31-950d-03dc10402b33', 'Larry Sweeney', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'ballotpedia.org/Fremont_Unified_School_District,_California,_elections; fremontunified.org/about/board/board-of-education-members/'),
  ('7a095172-5e28-4101-9787-4022f0b33631', 'b1f99ff3-8232-4da8-b240-fa36206d37ad', 'dc75ecb1-32af-448e-b23f-14dee9fad27f', 'Dianne Jones', NULL, 'unknown', NULL, '2022-12-01', 'month', 'elected', 'ballotpedia.org/Fremont_Unified_School_District,_California,_elections; fremontunified.org/about/board/board-of-education-members/'),
  ('4144cce9-5341-46d1-ae49-726ae27bfaf8', 'c5bafda7-20a1-49c6-9b80-e66a8d5ab5e4', '77641930-29ef-4687-89d8-11311278ea57', 'Rinu Nair', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'ballotpedia.org/Rinu_Nair; fremontunified.org/about/board/board-of-education-members/'),
  ('95a508ab-74a3-41e3-ba84-8d4f4b8db58d', 'b6b167d5-0762-4913-b61a-c45c61f303ad', '19c5b690-3769-48fb-9434-fc23c13c85c3', 'Vivek Prasad', NULL, 'unknown', NULL, '2020-12-01', 'month', 'elected', 'fremontunified.org/about/board/board-of-education-members/; ballotpedia.org/Michele_Berke'),
  ('7464a40f-1d25-469e-b6e7-dc2ccf722f76', '0952f897-7414-4ad3-af88-022de9e4971c', '65057f69-58a3-4ec7-bb3b-3849d3025038', 'Laurie Lieberman', NULL, 'unknown', '2026-12-10', '2010-12-01', 'month', 'elected', 'ballotpedia.org/Laurie_Lieberman; my.lwv.org/sites/default/files/leagues/santa-monica/smmusdboardelections1990-2020lwvsmpubliccomment28202213cattachment.p'),
  ('00676630-2e51-4cdb-bf70-9c6f3dcb7537', 'dc78ce32-d1d6-40f6-a200-dd8fb5a13f7d', 'a13db953-0d19-42ca-a14a-cd036370a697', 'Maria Leon-Vazquez', NULL, 'unknown', NULL, '2000-01-01', 'year', 'elected', 'smdp.com/leon-vazquez-to-lead-newly-reorganized-board/; smdp.com/santa-monica-malibu-unified-board-picks-latino-leadership/'),
  ('7319d4dd-9f45-488c-aa5b-a3ad3419a300', '063fd6f1-42f0-47dc-aa7d-7feac385c495', '9ced8cb9-536f-42de-abb0-53818c38e498', 'Jon Kean', NULL, 'unknown', NULL, '2016-12-01', 'month', 'elected', 'smdp.com/new-year-new-school-board-member/; smdp.com/kean-elected-santa-monica-malibu-school-board-president-as-staenberg-joins-board/'),
  ('48d3898e-fe64-46dd-a921-44a6b2172e1b', '5cbf44d9-91de-4fc9-b5f0-76e2ae236914', 'f69cefd4-b37f-4af1-94f8-f1a6e980e11d', 'Michelle Bailey', NULL, 'unknown', '2026-12-10', '2017-05-01', 'day', 'elected', 'pasadenanow.com/main/roy-boulghourjian-elected-president-of-the-pasadena-unified-board-of-education; ballotpedia.org/Michelle_Richardson-Bailey'),
  ('4064d6c3-6c6d-424b-81ff-6427c719968f', '24076e95-943f-4f94-afe3-05552575659c', '904b2e4d-47d3-446c-879f-6fbf638989fa', 'Michael Hooper', NULL, 'unknown', NULL, '2024-04-13', 'day', 'elected', 'thecomptonbulletin.news4usonline.com/2024/04/24/cusd-welcomes-new-board-member-michael-hooper/'),
  ('c2a7a21c-64f9-4b7d-afc8-05dc65407a02', '123e8e2b-4c4c-471f-80a4-216a1a73c50c', '8df07276-5b0d-4ab6-b257-9c053463701b', 'Alma Taylor-Pleasant', NULL, 'unknown', NULL, '2022-01-01', 'year', 'elected', 'ballotpedia.org/Compton_Unified_School_District,_California,_elections; 2urbangirls.com/2022-07-compton-board-trustee-retains-her-seat'),
  ('c4159526-076e-4cb8-9845-b2b1e9f9aab2', '41076964-edd9-4e7b-866f-79680545bb2c', '5bc35444-869d-430d-954b-209ae592c335', 'Cherise Moore', NULL, 'unknown', '2026-12-10', '2017-04-19', 'day', 'appointed', 'signalscv.com/2017/03/cherise-moore-selected-newest-member-hart-governing-board/; scvnews.com/april-19-william-s-hart-union-h-s-d-governing-board-meeting/'),
  ('d1152eb6-ddeb-4067-bea2-f9d5312c5252', '4cee37b3-76a5-40f8-ad03-f30be18886aa', '4dde344e-90e2-4b24-91b2-99ea41f5ea8d', 'Joe Messina', NULL, 'unknown', '2026-12-10', '2018-12-12', 'day', 'elected', 'scvnews.com/hart-district-elected-members-sworn-in; scvnews.com/messina-hart-school-board-prez-to-seek-2nd-term'),
  ('3babc27f-afbe-4905-8b7d-31ced662b691', '22969acc-f5d2-48de-8715-4eb67601cdba', 'bf9f9759-77f9-4203-a79a-db66cbc8b1d9', 'Erik Miller', NULL, 'unknown', NULL, '2020-12-15', 'day', 'elected', 'lbpost.com/news/life-lessons-how-a-lbusd-grad-navigated-a-difficult-path-to-become-the-school-boards-youngest-member; lbpost.com/news/politics/long-beach-unified-school-board-members-cruising-to-reelection'),
  ('a90621b9-1243-4735-ae8b-68173cca2eab', '2f601ba5-a8be-4947-961e-cbbb50b61f28', '7f943a54-7a32-4196-9449-c3a3e086d9c9', 'Juan Benitez', NULL, 'unknown', NULL, '2018-07-16', 'day', 'elected', 'lbpost.com/news/education/lbusd-benitez-board-president-election; lbpost.com/news/lbusd-board-swears-in-maria-isabel-lopez-elects-craighead-president'),
  ('5c14dbd3-2c69-40a6-98a9-36f6c4684de8', '028e1a70-5ac2-42ec-bc2e-eafc9dcc630e', '0be31acc-707a-44bd-9ed2-23a05f9873c8', 'Diana Craighead', NULL, 'unknown', NULL, '2012-03-27', 'day', 'appointed', 'lbpost.com/news/pta-leader-appointed-to-district-5-seat-of-the-lbusd; lbpost.com/news/long-beach-unified-school-board-race-sees-incumbent-in-lead'),
  ('84953d82-f759-47ef-9c91-378654a533e0', 'dafc1db2-758f-498f-93f8-4f632b0adc7a', '12fb9568-e100-4505-ab7b-4ba5381497c0', 'Linda Menges', NULL, 'unknown', NULL, '2015-12-01', 'month', 'elected', '24-7pressrelease.com/press-release/517145/marquis-whos-who-honors-linda-menges-for-expertise-in-the-education-sector; patch.com/california/calabasas/calabasas-school-board-elects-new-president-honors-cutbill'),
  ('cfb9ed5a-8cb4-4de2-85f6-bb6a65390d1d', 'b7dc60f1-7d9f-4ac8-abb1-a977ffd25d26', '5f78aeb3-1405-41bb-95bc-b920849c0c1f', 'Armond Aghakhanian', NULL, 'unknown', NULL, '2024-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4324; myburbank.com/?p=147151'),
  ('7e556155-5d13-572f-876b-f80a1029d982', '59160c91-1e45-5522-962a-948920f79145', 'd55888c9-0f25-4ddd-8031-87e8fbb7d815', 'John Cervantes', '2024-01-01', 'year', NULL, '2024-12-19', 'day', 'elected', 'files.smartsites.parentsquare.com/7144/12-19-24_minutes.pdf; chino.k12.ca.us/145712_3'),
  ('e264fa58-7548-533d-a403-a0ccbdda86b4', '5f76110b-eb6c-59b4-8c6a-c97e8722cc05', '087631a9-ad67-4a53-a099-a66c140db668', 'Sonja Shaw', '2022-11-01', 'month', NULL, '2022-12-15', 'day', 'elected', 'files.smartsites.parentsquare.com/7144/12-15-22_minutes.pdf; chino.k12.ca.us/145710_3'),
  ('bceb21c3-9eb0-42e6-89bd-329a5fd56343', 'f840a9af-8424-4762-8869-bcf4247ba129', '84f989d2-fbf0-48d8-8a8f-2c404057f4d3', 'Scott Harden', '2024-12-01', 'month', NULL, '2024-12-09', 'day', 'elected', 'pasadenanow.com/main/pasadena-unified-board-of-education-elects-new-officers-welcomes-members; coloradoboulevard.net/new-pasadena-unified-school-board-hold-first-meeting/'),
  ('87635aa2-79bc-4d7d-b087-afb697329210', '2518c7a6-f526-4df2-8364-ded34b122f21', '2999a129-39f8-428b-b733-4d944b060a92', 'Patrice Marshall McKenzie', '2022-12-01', 'month', '2026-12-10', '2022-12-12', 'day', 'elected', 'coloradoboulevard.net/michelle-richardson-bailey-elected-president-of-pasadena-unified-school-board/; pasadenanow.com/main/new-school-board-takes-seats-on-monday'),
  ('42248683-bf61-4754-a9f0-daabe7f78741', 'a8a5def3-8ce6-5a5a-b355-4ca27b94308c', 'd0b64c0b-bc63-43af-a812-44c6fbf48002', 'Russell Castañeda Calleros', '2022-12-01', 'month', '2026-12-10', '2022-12-13', 'day', 'elected', 'wuhsd.org/apps/news/article/1700563; wuhsd.org/apps/pages/index.jsp?uREC_ID=753074&type=d&pREC_ID=1160588'),
  ('b4c96951-d68f-4970-a126-ded778437deb', 'bdad532f-8f5a-41de-8b36-f4788aa451be', '959a53fe-3f1c-464a-8325-b82a2638fd67', 'Uyen Wong', '2026-01-01', 'year', NULL, '2026-07-01', 'month', 'unknown', 'arcadiacachamber.org/arcadia-unified-board-of-education-welcomes-new-leadership-and-continued-service/; ausd.net/apps/pages/Board'),
  ('53e6bd33-e92c-4d09-bb6b-6ffd28b65f6f', 'e941049b-f855-491e-aa7a-3d37bc781138', '1e39ca00-2f82-448e-bf6a-a2c182d86e95', 'Jennifer Vargo', '2024-01-01', 'year', NULL, '2024-07-09', 'day', 'unknown', '4.files.edl.io/034a/10/29/24/214034-8485b7d4-fb19-40cd-8634-e25bb4371550.pdf; 4.files.edl.io/f4e9/10/29/24/214034-78e1a8bb-a070-4b98-a2f6-e5486a93cf02.pdf'),
  ('2a138c9d-d32e-43fc-885f-02a2aabee3f6', 'dd2eccee-d3d8-5198-884d-c0758beb3b20', 'b29ae8d7-f004-45eb-b6c1-58331f963a8a', 'Ronald Trabanino', '2022-12-01', 'month', '2026-12-10', '2022-12-08', 'day', 'elected', 'files.smartsites.parentsquare.com/10694/2022-12-8_board_minutes_-_regular.pdf; elections.cdn.sos.ca.gov/county-city-school-district-election-results/2013/school-district-report-2013.pdf'),
  ('b454ba3a-b15c-42a9-b7a6-d7c21fc09307', '091e401b-e9cb-5aa1-90db-d76825b662d1', '3538d023-a7a9-4993-8612-daef9049815b', 'Maureen Masmela Chin', '2024-12-01', 'month', NULL, '2024-12-12', 'day', 'elected', 'files.smartsites.parentsquare.com/10694/2024-12-12_board_minutes_-_regular.pdf; elections.cdn.sos.ca.gov/county-city-school-district-election-results/2013/school-district-report-2013.pdf'),
  ('49604161-db6c-4ff3-8a85-6b9ecdfeaeef', 'dd088bfc-1d4d-476d-b16f-0d4da6ea88b6', 'e530b751-dfe6-43df-8180-c9ff150c01d8', 'Maria Isabel López', '2022-12-01', 'month', NULL, '2022-12-20', 'day', 'elected', 'lbpost.com/news/lbusd-bids-farewell-to-megan-kerr-ahead-of-being-sworn-into-city-council-seat; lbpost.com/news/lbusd-board-swears-in-maria-isabel-lopez-elects-craighead-president'),
  ('11b0edae-1bb8-4675-bf57-7ff70f485921', 'f9fb5725-733a-4748-9945-72f6b3827e90', '456fedeb-def2-49a0-ade2-1f790dc997f9', 'Byung Cho', '2023-03-01', 'month', NULL, '2023-04-03', 'day', 'elected', 'rbusd.community.highbond.com/Services/MeetingsService.svc/meetings/101/meetingDocuments; admin.easyreadernews.com/wp-json/wp/v2/posts?slug=about-town-redondo-rbpd-home-video-obaji-state-bar-trial-kaluderovic-c'),
  ('96b6639d-1b72-4f86-8447-8ab0c1a47e53', '2041c517-87c7-49c1-9ba4-d4fa75621728', 'f58049cf-c44f-452d-aa25-61b2fede3901', 'Hanh Archer', '2025-03-01', 'month', NULL, '2025-04-02', 'day', 'elected', 'rbusd.community.highbond.com/Services/MeetingsService.svc/meetings/49/meetingDocuments; admin.easyreadernews.com/wp-json/wp/v2/posts?slug=jim-light-leads-mayors-race-in-early-count&_fields=date,link,title,con');

CREATE TEMP TABLE ca_0834_early (office_id uuid, politician_id uuid, term_id uuid, full_name text, cur_start date, cur_precision text, cur_end date,
  first_start date, first_precision text, how_started text, evidence text) ON COMMIT DROP;
INSERT INTO ca_0834_early VALUES
  ('ebd23662-e010-44d8-8c61-0d0c66349128', 'f19575de-a7df-4ca5-9b7e-31c8b2522a97', 'e27df59b-f417-4da3-ac15-cc6d3597a9be', 'Jennifer Smith', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'santamonica.gov/press/2020/12/09/sue-himmelrich-selected-as-mayor-and-councilmembers-are-installed; smdp.com/meet-jen-smith-our-newest-school-board-member.md'),
  ('1ba9ac86-b841-44a0-90a7-0219308cdc57', '823b7595-5944-434a-9149-a32543b0069c', '568861b1-b7b2-4b43-ba50-40297a5a0141', 'Jennifer Hall Lee', '2024-12-01', 'month', NULL, '2020-12-07', 'day', 'elected', 'pasadenanow.com/main/new-pusd-board-to-be-sworn-in-on-monday; pasadenanow.com/main/pasadena-unified-board-of-education-elects-new-officers-welcomes-members'),
  ('574acfbe-fa49-44e2-ace5-9b167cf85b6c', 'aacc9d89-f7bd-4de2-98b8-34f6875ebaaf', '9bc5325b-8327-4357-90ec-fe618c0d37da', 'Tina Fredericks', '2024-12-01', 'month', NULL, '2020-12-07', 'day', 'elected', 'pasadenanow.com/main/new-pusd-board-to-be-sworn-in-on-monday; pasadenanow.com/main/pasadena-unified-board-of-education-elects-new-officers-welcomes-members'),
  ('80c39228-87bf-48aa-91db-2765145a51c8', '6844cb42-edd8-4d75-871c-b59870ea9921', 'dc3e7eec-fd7a-4142-aca0-5030c4014f77', 'Denzell Perry', '2026-07-21', 'day', NULL, '2022-07-01', 'month', 'elected', 'applications.compton.k12.ca.us/news-release/news/2022a/july/new-board-members; ballotpedia.org/Compton_Unified_School_District,_California,_elections'),
  ('e614a674-96b3-4293-9ad4-c5a3f57e19c0', '63d803ec-65e8-44fb-8532-7624c4044cda', 'd5af2e61-5e15-4887-8f97-efd49d3ed380', 'Micah Ali', '2024-04-16', 'day', NULL, '2020-01-01', 'year', 'elected', 'ballotpedia.org/Compton_Unified_School_District,_California,_elections; applications.compton.k12.ca.us/news-release/news/2018/january/2017-18-compton-shool-district-board-of-trustees-sworn-in'),
  ('18e35b48-77f6-4941-bd7d-6c65d673c210', 'fc44208d-3c10-41e8-83c9-874eb8e3f826', '30dc7ecf-af86-4402-9fa9-ff221c011bef', 'Sandra Moss', '2024-04-16', 'day', NULL, '2020-01-01', 'year', 'elected', 'ballotpedia.org/Compton_Unified_School_District,_California,_elections; thecomptonbulletin.news4usonline.com/2024/05/07/compton-welcomes-new-school-board/'),
  ('84114fcf-b875-445e-aa31-b4a04cc4614b', '1aed9fdb-9c5c-4751-b48a-359bcdde5653', 'a87e420e-3de1-4f80-8a1b-5a4f11330460', 'Satra Zurita', '2026-07-21', 'day', NULL, '2022-01-01', 'year', 'elected', 'ballotpedia.org/Compton_Unified_School_District,_California,_elections; 2urbangirls.com/2022-07-compton-board-trustee-retains-her-seat'),
  ('c4fc2217-2a98-40bd-bc5c-5950aa120f92', 'c2bd1ea5-7b05-4f71-834d-df4ba87b8174', 'af1fdf4d-fd18-432f-8521-bc79ad4a369e', 'Yesenia Cuarenta', '2022-12-14', 'day', NULL, '2018-12-01', 'month', 'elected', 'paramount-k12.community.diligentoneplatform.com/Services/MeetingsService.svc/meetings/199/meetingDocuments'),
  ('3d5f3d28-af12-4148-8a65-8c5be30b0f92', '36460189-7e2c-411f-b6fd-81287a04971b', 'f059d8ac-efbb-44da-bd08-86091aeb6c29', 'Sonia Olmos', '2022-12-14', 'day', NULL, '2018-12-10', 'day', 'elected', 'results.lavote.gov/text-results/3861; paramount-k12.community.diligentoneplatform.com/Services/MeetingsService.svc/meetings/112/meetingDocuments'),
  ('5f7f2d2e-d47f-4900-9b56-5cd3526c4483', 'b6f8340c-37a6-486d-97cd-41ab2dcaa477', '458247c0-c50c-4d71-8a92-e46980eff62f', 'Jaime Lopez', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'wuhsd.org/apps/pages/index.jsp?uREC_ID=753074&type=d&pREC_ID=1160588'),
  ('709daeb2-6941-45b4-b50e-a2c8b037e6e0', '83daf8b2-59bb-5513-8ea6-315fdf5cb6a1', 'ff3d49ed-40a0-4734-a7c1-051e22535e6a', 'Josefina E. Canchola', '2024-12-01', 'month', NULL, '2023-07-18', 'day', 'appointed', 'wuhsd.org/apps/pages/index.jsp?uREC_ID=753074&type=d&pREC_ID=1160588; results.lavote.gov/text-results/4324'),
  ('00bad385-8e19-4073-ac73-7b67066feb3c', 'a200fd4d-7eab-41e6-b145-a57df1bbc4de', '8b3ef02b-3b2e-4e55-aa58-552865f54723', 'Stephanie Serrano', '2024-12-17', 'day', NULL, '2020-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4324'),
  ('8c0ef3e2-34f3-4558-bb53-177578938ae9', '9ca8d70e-84a3-40d9-a16a-17d3eab16479', '0af98683-d52b-4e0f-ac95-1b57d0a1eaed', 'Joe Magallanes', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'ballotpedia.org/West_Covina_Unified_School_District,_California'),
  ('7646091b-eed4-4cfd-8e58-5457dc88a2c6', 'fc2a669c-6e7f-43b5-8ba4-3fe6ea0ea2b6', 'a236bf9f-cb2c-4eff-ae15-41c8b057a371', 'Michael Flowers', '2024-12-01', 'month', NULL, '2014-02-01', 'month', 'appointed', 'ballotpedia.org/Michael_Flowers_(California); ballotpedia.org/West_Covina_Unified_School_District_elections_(2015)'),
  ('0b2ed3ff-b492-4063-829c-3f61c132197a', '6e76b0be-ac38-4ad7-8473-ed468196d1c6', '0d2acc0d-3d29-4ee7-ba05-cb665caa53c1', 'Rose Lopez', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'ballotpedia.org/West_Covina_Unified_School_District,_California'),
  ('10047a98-d090-4183-8bff-8a1bee926b0f', 'b8aa42f2-6bce-4531-a7c2-1b2398cf6ed1', '5d35bd17-d770-48c8-af20-21cf6632802f', 'Eileen Miranda Jimenez', '2022-12-01', 'month', '2026-12-10', '2009-12-01', 'month', 'elected', 'gov.ca.gov/2026/11/25/governor-newsom-announces-appointments-44/; ballotpedia.org/Eileen_Miranda_Jimenez'),
  ('4528def6-508b-41e6-83c4-ec3bc8ea57b6', '3aca5f48-3e5b-414c-9221-b4f08c493d67', '8fed1f5e-ab1a-497b-88b0-bde9e38ac38e', 'Juanita Cruz', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'ballotpedia.org/West_Covina_Unified_School_District,_California'),
  ('dc4660e2-981c-4fc1-93ba-4248acea61e9', 'bf4ff7ca-a4e8-417a-9ab2-e076913baa59', '2f4003ad-3bf6-45be-811a-6595b84e8bdd', 'Liliana Magana', '2024-12-13', 'day', NULL, '2020-12-01', 'month', 'elected', '4.files.edl.io/b351/12/16/26/232400-8ff6a107-2eac-4d1c-97c9-0fc73b49196e.pdf'),
  ('e3bf77b8-b85e-4d75-8d92-d82f7df7adfd', 'eff8f08a-1b32-4870-9fad-ebd1b10e04cf', '7eb12d87-f905-4c6b-a824-b9ec3540b314', 'Elizabeth Cabrera', '2024-12-13', 'day', NULL, '2020-06-09', 'day', 'appointed', '4.files.edl.io/0311/07/15/21/151042-0b8620eb-5424-4ba7-8ef0-97c0c0c8679d.pdf; 4.files.edl.io/d078/07/15/21/151042-ae0d8837-74a3-4a1c-bcf4-aefcb943ac24.pdf'),
  ('99fbf9a9-800c-4058-a73a-40d77857c56a', '227ea46f-a314-4953-bd5b-1898eb4450fa', 'b8ff47dc-7cd4-4631-872d-09770db49eea', 'Marisol Madrigal Uribe', '2022-12-14', 'day', NULL, '2018-12-01', 'month', 'elected', '4.files.edl.io/258c/11/20/26/225735-eb711bd1-0803-4d57-9161-fa09303a1227.pdf'),
  ('8cab742a-77b0-4fca-b43b-505b283b6fb2', '4a3eceeb-f4b1-4b2a-80ed-d52fe3747401', 'afb8eda8-4956-4473-ab16-950f21d4c897', 'Jennifer Gutierrez', '2022-12-14', 'day', NULL, '2018-12-01', 'month', 'elected', '4.files.edl.io/b351/12/16/26/232400-8ff6a107-2eac-4d1c-97c9-0fc73b49196e.pdf'),
  ('51265d6b-e523-417f-9ec7-965b5effcb8c', 'f9e80b26-9155-45cb-a1bc-83b35d0c70ec', '63833881-d4d3-422a-8a61-475bf944969a', 'Amanda Stern', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'beverlyhillscourier.com/2025/12/18/new-bhusd-board-officers-are-appointed-amid-shake-up/'),
  ('4b9673ab-608b-48f2-b689-2ad0654d6dcb', '51d0499a-39c9-4a2c-89ee-888a417af7f6', '3740f82a-6393-44fc-9b19-507dc3e7b63b', 'William Mayes', '2024-12-19', 'day', NULL, '2024-03-01', 'month', 'appointed', 'avpress.com/news/district-settles-on-trustee-area-map/article_6f373070-f653-11ef-8b5c-5fa262282aff.html'),
  ('abf18c03-9e18-4d18-89ed-cf158b73aaff', '0c48db54-bd7b-47f4-afad-c76d02a4cea4', '2d68bf02-94f1-4145-9e1b-c90bf313fe1b', 'Jorge De Jesus', '2024-12-19', 'day', NULL, '2023-08-17', 'day', 'appointed', 'avpress.com/news/new-acton-agua-dulce-trustee-has-his-first-meeting-thursday/article_d78dc376-4161-11ee-947b-d7e8cbc7e62; avpress.com/news/district-settles-on-trustee-area-map/article_6f373070-f653-11ef-8b5c-5fa262282aff.html'),
  ('11449005-ea66-42a7-9ec0-67cf22a5d3f0', 'b850d1d7-d65f-4fdb-8b8d-7e5d1725e60f', '00ddd2a6-10c8-49e8-b4e5-d70467f9c241', 'Ken Pfalzgraf', '2022-12-15', 'day', NULL, '2016-12-01', 'month', 'elected', 'results.lavote.gov/text-results/3496; results.lavote.gov/text-results/3861'),
  ('c5b098ac-9659-4a59-9a20-93ada26b5142', '259c732c-3581-4951-8325-8f0fb0785c6c', 'a882642c-86a9-4fbf-812b-cc9aff0101b7', 'Brianna Taksony', '2024-12-19', 'day', NULL, '2021-06-01', 'month', 'appointed', 'avpress.com/news/aadusd-to-appoint-new-trustee/article_74e8ad68-d3da-11eb-a5eb-3bcaa8852783.html; avpress.com/news/district-settles-on-trustee-area-map/article_6f373070-f653-11ef-8b5c-5fa262282aff.html'),
  ('eac642a5-df3e-4e3b-b47f-e1ee738b0824', 'fd6ce9a2-b7ef-52cb-8079-5428ad39cdab', '61bf7198-1cdc-4f5a-b09a-1fef4781ace4', 'Marisela Ruiz', '2022-12-01', 'month', '2026-12-10', '2016-02-01', 'month', 'appointed', 'cvuhsd.org/apps/news/article/542694; cvuhsd.org/apps/pages/index.jsp?uREC_ID=391599&type=d&pREC_ID=888673'),
  ('6245bff0-ee6a-4991-8792-09a35ad63290', '148e431d-7313-47cc-ae4f-aadba0f7f33e', '022fb0a3-b4c1-46ad-bb61-c84894019223', 'Hugo Rojas', '2022-12-01', 'month', '2026-12-10', '2009-12-01', 'month', 'elected', 'cvuhsd.org/apps/pages/index.jsp?uREC_ID=71922&type=d&pREC_ID=448871; elections.cdn.sos.ca.gov/county-city-school-district-election-results/school-district-report-2009.pdf'),
  ('c348a675-54c7-5b9f-9948-c60e13056f9c', '60513074-ebf1-4bd9-8a46-4feee43fcff6', 'dc841241-be79-4333-ab8a-52abe70ce118', 'Gloria Ramos', '2024-12-01', 'month', NULL, '2007-12-01', 'month', 'elected', 'cvuhsd.org/apps/pages/index.jsp?uREC_ID=71922&type=d&pREC_ID=120491; elections.cdn.sos.ca.gov/county-city-school-district-election-results/school_district_report_2007.pdf'),
  ('90db7b74-576a-44fb-acda-b0b9009e7c70', '1d2f9313-f72f-5595-89a8-f41faa903db9', 'ff802c9d-da11-48af-82c7-1c66bd07f06b', 'Estefany A. Castañeda', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'cvuhsd.org/apps/pages/index.jsp?uREC_ID=126499&type=d&pREC_ID=1844804'),
  ('04a7b55a-c3ef-4c88-ae34-ffc7d9e0a465', 'caf0babc-cc93-5e4d-9358-5259f37f0f7a', 'c3a7b56e-6d3e-4437-b87c-e741fbca34e9', 'John Curiel', '2022-12-01', 'month', '2026-12-10', '2005-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/school_district_report_2005.pdf; antelopevalleyonline.com/westside-union-board-race-set-for-nov-3-election/'),
  ('9fb32ef4-90c9-4f38-b371-3d821168cc39', '0949b0ec-9f4d-526f-a939-5ccb3ff157c5', 'a305da0d-a3c5-4e70-a545-c69f49e7124f', 'Christopher Grado', '2024-12-01', 'month', NULL, '2019-06-01', 'month', 'appointed', 'avpress.com/news/grado-tapped-to-fill-open-seat-on-westside-board/article_2cb5285c-9c8a-11e9-a988-079906112f63.html; antelopevalleyonline.com/westside-union-board-race-set-for-nov-3-election/'),
  ('c61efa65-95cf-4b35-a6bb-2e7f4d4cef41', '33423034-becb-58d2-b1e2-78eb79d6038f', '6cb95d35-a2f7-4f66-ae26-a4a3303d6753', 'Jennifer Navarro', '2022-12-01', 'month', '2026-12-10', '2017-02-01', 'month', 'appointed', 'avdailynews.com/single-post/jennifer-navarro-seeks-reelection-to-westside-union-school-governing-board; antelopevalleyonline.com/westside-union-board-race-set-for-nov-3-election/'),
  ('656c7e5d-2376-487b-a671-f9460ad5554e', 'b9479e0b-44fa-5d7e-b6a9-7f9ee87c432d', '05b17df5-7029-4f56-a3fe-f8928d5b03e3', 'Joseph "Joe" Pincetich', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2015/schooldistrict-report-2015.pdf; elections.cdn.sos.ca.gov/county-city-school-district-election-results/2011/school-district-report-2011.pdf'),
  ('9e40b010-5d00-4d3e-a553-92d4e5752c9b', 'fc5385d9-5b63-4dfa-9568-d91f4577c5cd', '24814dfb-a47f-44fe-bd39-e73ae40830ef', 'Shelley Ryan', '2022-12-01', 'month', '2026-12-10', '2013-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2013/school-district-report-2013.pdf; patch.com/california/sanmarino/jack-ryan-chang-win-seats-on-san-marino-school-board'),
  ('4b1895c4-923d-449c-b12e-c0c6e890671f', '2bba1c13-f1e5-4ae9-9633-71229f75b452', '0441916e-627c-47c9-9bb2-9de9063eca81', 'C. Joseph Chang', '2022-12-01', 'month', '2026-12-10', '2001-12-01', 'month', 'elected', 'outlooknewspapers.com/sanmarinotribune/san-marino-unified-board-president-passes-the-baton/article_1ea91491-6640-4436-80; elections.cdn.sos.ca.gov/county-city-school-district-election-results/school_district_report_2001.pdf'),
  ('c2997ce8-9e67-45d6-9e97-8f7d6f32b2f4', '5124888c-a95c-4027-a1ee-2a495b009447', 'fdd07441-18b9-4ff4-8ffa-144ce567d923', 'Francesca Gill', '2024-12-01', 'month', NULL, '2022-12-01', 'month', 'elected', 'smusd.us/apps/pages/index.jsp?uREC_ID=242685&type=d&pREC_ID=570576'),
  ('e008fc2c-e56f-4e88-b67d-1fc83317264e', 'ed4e27bb-b4c0-400b-9c99-c3c696c44d67', '7355adbc-eb9e-4597-84b7-9d20ef78a341', 'Esther Mejia', '2022-12-01', 'month', '2026-12-10', '2020-01-01', 'year', 'elected', 'results.lavote.gov/text-results/4140; erusd.org/apps/pages/board-of-education'),
  ('f44419bb-a327-4679-8ae2-e4e6d418bfb0', 'b1c4c42c-3f83-4953-a979-00d440164573', '3148a722-4388-48bf-9e53-de4640b1d6a7', 'Arlene Perez', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'erusd.org/apps/pages/board-of-education'),
  ('cf23db9e-ed5b-4edf-af7a-e6c60824e3d7', '384e7233-b0de-495b-821f-a1b6b95a7164', 'a44e871b-d8c0-4fdf-b0d9-da518d9d4a86', 'Karissa Adams', '2024-12-01', 'month', NULL, '2022-12-01', 'month', 'appointed', 'pasadenanow.com/pasadenaschools/karissa-adams-appointed-as-provisional-member-of-spusd-board-of-education/; spusd.net/apps/pages/index.jsp?uREC_ID=756712&type=d&pREC_ID=1164013'),
  ('84ad8de7-8128-43f7-97fe-ce93175210db', '3a693b5e-46b9-4727-bab0-24e6ff4a96b3', '510766da-61d2-4fad-a2fa-0ef45de344b9', 'Shirley Yee', '2024-01-01', 'year', NULL, '2020-07-10', 'day', 'elected', '4.files.edl.io/9ce9/10/29/24/215129-88129916-44df-4987-8093-9fe640bfed91.pdf; 4.files.edl.io/034a/10/29/24/214034-8485b7d4-fb19-40cd-8634-e25bb4371550.pdf'),
  ('a837645a-e737-4f4c-b7da-a7fe73525694', 'bd7b47db-2ea9-4005-a135-82e09eeb76db', '9ec60702-339e-4c02-aa6a-b3e44953d065', 'Leigh Chavez', '2026-01-01', 'year', NULL, '2017-07-11', 'day', 'elected', 'arcadiacachamber.org/arcadia-unified-board-of-education-welcomes-new-leadership-and-continued-service/; agendaonline.net/public/Meeting.aspx?AgencyID=65&MeetingID=30755&AgencyTypeID=1&IsArchived=True'),
  ('4ae07329-dd5d-4002-ab7c-0ecd61219cd1', '59f32fc4-ee40-45eb-973b-584819aebef7', '2866a5a4-bd5a-42ee-8704-b0a7274a7a70', 'Raymond Cheung', '2024-01-01', 'year', NULL, '2020-07-10', 'day', 'elected', '4.files.edl.io/9ce9/10/29/24/215129-88129916-44df-4987-8093-9fe640bfed91.pdf; 4.files.edl.io/034a/10/29/24/214034-8485b7d4-fb19-40cd-8634-e25bb4371550.pdf'),
  ('9884ac4c-b91c-4d35-863d-cbf6a3f12912', 'c4d72241-cf6d-5b5b-b3fc-7d2b6e2c8552', 'c5c373d4-7c81-495f-a3b4-3c754eb165a2', 'David Siegrist', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2015/schooldistrict-report-2015.pdf; emcsd.org/apps/pages/index.jsp?uREC_ID=1566382&type=d&pREC_ID=2631375'),
  ('93f28691-c942-4e32-905f-d26afcdaaa4f', 'c2aa3258-95ef-58cb-913c-9cf7db8b55c4', 'f0cd9f7d-8125-4291-8e6f-2848bc52a723', 'Jennifer Cobian', '2024-12-01', 'month', NULL, '2015-01-01', 'year', 'appointed', 'ballotpedia.org/Jennifer_Cobian; emcsd.org/apps/pages/index.jsp?uREC_ID=1566382&type=d&pREC_ID=2631375'),
  ('28cb63a8-3dda-4e9b-a0ea-bbaeecd9930b', '2da3e36f-45e0-5591-a5ae-ea1dce87c5d0', '891be11e-5a8c-4623-ab5c-d0522dc21977', 'Lisette Mendez Garcia', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'emcsd.community.highbond.com/document/4312; emcsd.org/apps/pages/index.jsp?uREC_ID=1566382&type=d&pREC_ID=2631375'),
  ('e9994d5a-8b43-48e4-96f6-0643116b41c2', '254e533d-d131-5b34-9027-99a81f545b88', 'bffbe267-40f0-4f33-a669-873314f7f6ba', 'Cesar Peralta', '2024-12-01', 'month', '2026-12-10', '2024-04-22', 'day', 'appointed', 'gidley.emcsd.org/apps/news/article/1922061; emcsd.community.highbond.com/document/4312'),
  ('95ee13cd-7b88-47e1-8ceb-1b9e6e5df698', '9a9b7832-8326-4682-8dc6-b89ab50ed98f', 'a733414a-ec35-48dd-ad6d-0e8f4354836d', 'Kathleen Cross', '2026-07-14', 'day', NULL, '2022-01-01', 'year', 'elected', 'gusd.net/board-members-past-and-present; crescentavalleyweekly.com/news/08/11/2022/school-resource-deputy-at-cvhs-and-rosemont-approved-by-gusd/'),
  ('d1493023-2c03-4438-851e-c6481ad447bd', '36ee4568-b12d-58f8-b642-2ea716ce9de3', '17fd84a8-2c49-4614-9dbb-ff07c873d32c', 'Vicente Bravo', '2024-12-01', 'month', NULL, '2019-01-24', 'day', 'appointed', 'schoolnewsrollcall.com/wp-content/uploads/2022/09/HA_MAR_19.pdf; schoolnewsrollcall.com/wp-content/uploads/2025/09/HA_SEPT_25.pdf'),
  ('f8f587c9-336e-4864-8b36-71db45c14736', '43667ed4-9a14-5c58-a2ae-d6667f241ba6', '05275648-9adb-410c-8658-561accf6ced7', 'Eugene Krank', '2022-12-01', 'month', '2026-12-10', '2009-12-01', 'month', 'elected', 'lavote.gov/documents/svc/11032009_COM.pdf; lavote.gov/Documents/Election_Info/11052013_CANDIDATEGUIDE.pdf'),
  ('f55cad21-3c07-4fd0-aeb6-e1b5cc4bec6b', '54a7eed3-9757-56a8-a493-5cdd4f1370a6', '631ebe5f-7032-4195-b87a-279ae9acc873', 'Luciano Aguilar', '2022-12-01', 'month', '2026-12-10', '2012-02-01', 'day', 'appointed', 'schoolnewsrollcall.com/wp-content/uploads/2022/09/HAW_03_12.pdf; lavote.gov/Documents/Election_Info/11052013_final_list_of_qualified_candidates_to_appear_on_the_ballot.pdf'),
  ('3287bd08-7cd4-4ea5-a918-e8a48f157e20', '2ab06b40-d436-43fe-bda7-dfa62afc6820', '79d198a8-fefd-4e57-b9d2-0c9d54cf2af7', 'Jose J. Rodriguez', '2024-12-16', 'day', NULL, '2020-12-01', 'month', 'elected', 'web.dusd.net/board-of-education/'),
  ('5f5279d7-be5c-4a32-b35d-3cadb64346d8', '28c45db2-e9ac-4314-b7fa-4173e8b3e770', '60b87af5-5077-4b5f-bae9-ed2d5ffbc1ed', 'Giovanna Perez-Saab', '2024-12-16', 'day', NULL, '2018-12-11', 'day', 'elected', 'thedowneypatriot.com/articles/downeys-new-leaders-take-oaths-of-office; web.dusd.net/board-of-education/'),
  ('85327482-42a3-4867-82af-097031da25a6', 'f80c60af-567b-46eb-8233-458560988f96', '08d81b84-f376-4da1-815a-7a63b6350b27', 'Linda Salomon Saldaña', '2024-12-16', 'day', NULL, '2020-12-01', 'month', 'elected', 'web.dusd.net/board-of-education/'),
  ('e88ca57e-d1ce-4f3b-a84b-43b2dc979910', 'f1a3e9aa-23fb-43cc-8960-7aaea0496a8e', '8921f702-2e4b-46e9-93c3-dfa354826c28', 'Nancy A. Swenson', '2022-12-13', 'day', '2026-12-10', '2005-01-01', 'year', 'elected', 'web.dusd.net/board-of-education/; web.dusd.net/warren/2021/05/16/nancy-wright-swenson-class-of-1970/'),
  ('192e834e-bf8c-4e6a-a87c-e2132cd6f953', 'b6d0e001-d3db-409b-8dd6-9fcde92db129', 'd3b0ab4b-cbd3-4520-a638-e4976bb3723a', 'D. Mark Morris', '2024-12-16', 'day', NULL, '1982-01-01', 'year', 'unknown', 'web.dusd.net/board-of-education/; thedowneypatriot.com/articles/morris-elected-school-board-president-for-6th-time'),
  ('580a635e-2a11-5aab-a839-c33b47c7c94c', '15f10a3a-07dd-564f-b3e6-7ce593c837e8', 'ec74f37f-bb41-465f-9ff2-0c7a3855016c', 'Erin Wilson', '2024-12-01', 'month', NULL, '2023-07-01', 'month', 'appointed', 'signalscv.com/2023/07/wilson-sworn-in-as-new-hart-board-member; hartdistrict.org/apps/news/article/1782917'),
  ('59f1b46b-dc9d-40ee-8e6b-2633bb8daa5c', '99b82306-74b6-546d-808c-30aa7b757b18', 'fab49da5-e312-4193-9b1e-91bad14494e5', 'Veronica Castillo', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'results.lavote.gov/text-results/967; lavote.gov:443/documents/final-list-of-qualified-candidates-.pdf'),
  ('8100c81e-d4c3-425d-9b7e-0aea417f7f32', 'b6213010-3dbd-4b3e-8aa7-0ac125b70f5e', '7d2897d1-aa2b-429e-a869-ad16427fda48', 'Caroline Anderson', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'lcusd.net/apps/pages/index.jsp?uREC_ID=346325&type=d&pREC_ID=staff'),
  ('9852f4a3-238c-4743-9aa6-f92add97da48', '6aee7b39-93c7-48bc-8ad6-be6fa52a3707', '51a80b2b-5005-4df2-81b7-ab14b2e74b77', 'Josh Epstein', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'lcusd.net/apps/pages/index.jsp?uREC_ID=346325&type=d&pREC_ID=staff'),
  ('06396e01-acee-4074-99c9-ff684e4d8f54', '9c2984dd-aed7-4447-ac6e-91d3341a2835', '481b84be-0608-4cf8-9e04-df26dffbd889', 'Dan Jeffries', '2022-12-01', 'month', '2026-12-10', '2013-12-10', 'day', 'elected', 'lacanadaonline.com/photos/tsn-vsl-photo-gallery-outgoing-lcusd-school-board-and-incoming-new-lcusc-school-board-meeting-; crescentavalleyweekly.com/?p=46550'),
  ('a1ea0687-c03d-4131-9754-4692794b92c1', '1873a41a-e325-4835-a9f5-0ad34ec6a73e', 'f90bcbee-9bb9-4028-9051-e89fc4f09f87', 'Dena Florez', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'bassettusd.org/apps/pages/index.jsp?uREC_ID=1184491&type=d&pREC_ID=1429114'),
  ('5d779697-2865-4047-a919-acee7f27c180', '16a82de0-755d-4e2e-87fa-1d1f86cdfdb2', '081fb96c-0b47-46e1-99ff-63851bf3933a', 'Patrice Stanzione', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'bassettusd.org/apps/pages/index.jsp?uREC_ID=1184491&type=d&pREC_ID=1429114'),
  ('b520fb0f-ef88-4093-af34-1bd9ad455d7d', 'eaa58900-095c-4449-b918-18915d6fe21c', '861a5f73-f282-4db8-9698-d2430191d721', 'Margaret Evans', '2024-12-01', 'month', NULL, '2015-01-01', 'year', 'elected', 'ballotpedia.org/Margaret_Evans_(California); ourweekly.com/2015/04/09/one-inglewood-school-board-race-could-be-headed-ru/'),
  ('c259cf32-6f5e-4a23-97a6-cfa7d0076f6f', 'e61f89a1-db90-47cf-8bf0-343f9c4f389a', '3690bef6-54b3-4ef2-8abf-8a9b482f27f6', 'Ernesto Castillo', '2024-12-01', 'month', NULL, '2022-12-01', 'month', 'elected', 'results.lavote.gov/ElectionResults/GetElectionData?electionID=4300; results.lavote.gov/ElectionResults/GetCounterData?electionID=4300'),
  ('71c94a18-a6ac-45a3-8ded-d4045efe5f5e', 'd8e946f1-06a4-4d3d-92f3-d24198d5e933', 'e891bbbb-8789-4160-9117-66962cb0bd26', 'Doug Otto', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'sigtrib.com/?p=54515; lbpost.com/news/life-lessons-how-a-lbusd-grad-navigated-a-difficult-path-to-become-the-school-boards-youngest-member'),
  ('099eecaf-9190-4e83-878b-8aba5a695749', '41c5f927-42c8-5310-b7ac-c17634ca5b19', '8587b054-cbd2-4c61-a0b2-b2b4c951e71c', 'Bonnie J. Coronado', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'unknown', 'lavote.gov/Apps/CandidateList/Index?id=3861; lavote.gov/Apps/CandidateList/Index?id=4348'),
  ('050ab901-607b-424f-86f5-5fe01ad8d869', '080c8e8c-4d3f-53c6-b101-7f57a780d0bf', '44a8e22e-3cef-4231-986f-ad89b3d80d7d', 'Cathy Burris', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'unknown', 'results.lavote.gov/text-results/4193; lavote.gov/Apps/CandidateList/Index?id=4324'),
  ('466a3b7d-0caa-4f9d-8405-708804d2cfa4', '1275ebdd-c7ab-5b41-8932-143ada0bb53e', '462d791f-b687-4d59-abab-0e8f44450c26', 'Ann M. Phillips', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'unknown', 'lavote.gov/Apps/CandidateList/Index?id=3861; lavote.gov/Apps/CandidateList/Index?id=4348'),
  ('39028c31-c6fa-4734-a78a-d38c135f959d', '60f3632e-892a-4c7a-bd10-92994858eaa1', 'c4ffea07-6355-4d49-8e57-a4fb0da08ce1', 'Angela Cutbill', '2022-12-01', 'month', '2026-12-10', '2013-12-01', 'month', 'elected', 'westlakerevelations.com/2013/12/11/lvusd-swears-new-board-members/; results.lavote.gov/text-results/3861'),
  ('bb531826-b719-4159-b5c8-42735da3c49b', '8622fa01-401f-4638-9511-a502050eaa4f', '73c80109-14bf-4d1d-977c-baa3a408720c', 'Dallas Lawrence', '2022-12-01', 'month', '2026-12-10', '2013-12-01', 'month', 'elected', 'westlakerevelations.com/2013/12/11/lvusd-swears-new-board-members/; results.lavote.gov/text-results/3861'),
  ('4575b279-838e-469c-aa7c-4b460511c7d7', 'dfa37b57-a204-5db8-9010-d68a773807fb', 'effab573-e6ac-4cf6-a4a6-1b5058093d69', 'Keith Giles', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'lancsd.org/Board-of-Trustees/Meet-the-Board/index.html; lavote.gov/Documents/Election_Info/11032015_CandidatesOnBallot.pdf'),
  ('150bfc08-2f73-4ce5-99df-3c7020dabbd8', 'd34d8972-b563-5aef-bb04-1d3161698faa', '80fb691c-7b20-4d9a-b69a-fed4001bb01e', 'Greg Tepe', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'lavote.gov/Documents/Election_Info/11032015_CandidatesOnBallot.pdf; lavote.gov/Apps/CandidateList/Index?id=4324'),
  ('d1b6166b-c7b5-440e-8251-9d41af22244b', '053ba101-06bc-4d39-a998-95eff7c977a8', '645a9512-02ed-40d3-92d7-82473b716e1d', 'Dieema A. Wheaton', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'unknown', 'lavote.gov/Apps/CandidateList/Index?id=4324'),
  ('98464401-cad8-452f-9203-8c295fd8663c', 'b261afca-4cb9-4a59-9521-704307bf69d4', '65cceb98-5a71-4bcf-a056-5cc3d3040a61', 'Tracey I. Miller-Zarneke', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'unknown', 'lavote.gov/Apps/CandidateList/Index?id=4348'),
  ('5dfb2199-213c-4bb4-9fa2-c7d416b7ec0a', 'b8805582-53b8-4143-88ee-620f00ca989f', 'c4378ba0-8bad-44a1-8168-eb7e4fa78f5e', 'Raymur Flinn', '2023-03-01', 'month', NULL, '2019-04-23', 'day', 'elected', 'rbusd.community.highbond.com/Services/MeetingsService.svc/meetings/181/meetingDocuments; admin.easyreadernews.com/wp-json/wp/v2/posts?slug=avrick-steps-away-flinn-joins-the-board&_fields=date,link,title,conten'),
  ('9f284e0d-e86b-4aa0-bd7d-3c82bc09bbd7', '190879aa-e6ce-4fba-9e12-0ee61093132d', 'c28bf5f4-3682-4caf-a656-541733a95234', 'Dan Elder', '2025-03-01', 'month', NULL, '2021-04-27', 'day', 'elected', 'rbusd.community.highbond.com/Services/MeetingsService.svc/meetings/141/meetingDocuments; rbusd.community.highbond.com/Services/MeetingsService.svc/meetings/49/meetingDocuments'),
  ('e420988a-7b15-4a7f-bfbd-99135faad785', '27dd8106-00d6-412e-bab1-90547d03df09', '421faa6e-dde7-4f4e-a691-9d11b1bfa59a', 'Rachel Silverman Nemeth', '2025-03-01', 'month', NULL, '2021-04-27', 'day', 'elected', 'rbusd.community.highbond.com/Services/MeetingsService.svc/meetings/141/meetingDocuments; rbusd.community.highbond.com/Services/MeetingsService.svc/meetings/49/meetingDocuments'),
  ('260a6892-1d5b-4eb1-85c1-50874d516dcf', 'b5eb36c0-877f-4cf5-8f24-ed48b6fd8ced', '8c191576-9ca5-48bb-9c4f-deac661f7b56', 'Gary Hardie Jr.', '2024-12-01', 'month', NULL, '2014-01-01', 'year', 'appointed', 'caschoolnews.net/?p=30899; results.lavote.gov/text-results/967'),
  ('447f4b0e-5ace-4d59-85c5-8c4740c207d7', '7a78f35a-26ea-4d75-9192-d4299ee8efdf', '7d16f654-5a92-4afa-9062-c6f6d77bf603', 'Julian Del Real-Calleros', '2022-12-01', 'month', NULL, '2021-01-01', 'year', 'appointed', 'caschoolnews.net/?p=30899; results.lavote.gov/text-results/4348'),
  ('e336d32f-53a4-40bb-a393-17e6398c2ef1', 'f56f8ef5-102b-4706-b0b3-cc71ddb7c389', 'f00bb3c6-57bc-43d8-95a9-90bcb1087302', 'Alma Carina Castro', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'see evidence file'),
  ('b0e2f393-870c-4615-8dde-3fef6f72f1ae', '88216292-7a3c-4e49-ac4a-722a1b3764e4', '22325a7a-2d04-4a71-aa5e-d41fb912be99', 'Maria G. Lopez', '2024-12-01', 'month', NULL, '2003-01-01', 'year', 'appointed', 'caschoolnews.net/?p=30899; ballotpedia.org/Lynwood_Schools_Recall_of_Board_Members,_2009'),
  ('39373ded-83ca-4b4b-be60-9142f0b91fe7', '6c43482f-7ede-443a-aa87-072d1c555eb6', 'c9d1cd23-bde2-45ba-b58b-dfc3879ffe23', 'Alfonso Morales', '2022-12-01', 'month', NULL, '2005-01-01', 'year', 'elected', 'caschoolnews.net/?p=18660; caschoolnews.net/?p=30899'),
  ('04f8783a-3549-4b04-a486-63c77d5c1b13', '1baf211d-d0c6-5447-9abf-fb97442a2e73', '5d2043b2-29f6-49bc-98d9-8aa4f896aeff', 'Angeles Gonzalez', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4348'),
  ('d98af431-8750-4bae-8aa2-8958e6140f78', 'a737ac13-b26e-4f19-acf6-bac92694b30b', 'e7b11f0c-a916-4d10-a49f-ff31c1171fa0', 'Ami Gandhi', '2024-12-01', 'month', NULL, '2021-05-17', 'day', 'appointed', '4.files.edl.io/d327/05/20/21/225702-06910408-2fa9-44ff-b94c-b620347fdaf2.pdf; pvpusd.net/apps/pages/index.jsp?uREC_ID=361970&type=d&pREC_ID=791785'),
  ('1148a626-5f57-4909-821a-00c495523c8f', '0e75d5f3-de3a-5d99-a3c3-c9559d1f5966', 'ebafe0d9-b456-4332-b850-1eace0700c5d', 'Shelley Weinstein', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'unknown', 'sssd.k12.ca.us/members; scvnews.com/supes-ok-sulphur-springs-switch-to-even-year-elections'),
  ('2c7f54da-7532-4e50-8e1d-569862aa67d2', '8263026b-8e62-5673-b484-6dee1e417215', '28da260d-3ffc-4d1d-8405-937fa247b014', 'Denis DeFigueiredo', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'lavote.gov/Documents/Election_Info/11032015-CancelledElections.pdf; scvnews.com/supes-ok-sulphur-springs-switch-to-even-year-elections'),
  ('ec1e490c-6ce7-4b7a-924c-be2fa974cc7a', 'a545cd9e-d294-5bef-9a09-b6ce31a39a20', '8fffb660-213e-4869-8c49-54ea1f99a7bd', 'Paola Jellings', '2022-12-01', 'month', '2026-12-10', '2020-06-17', 'day', 'appointed', 'signalscv.com/2020/06/sulphur-springs-names-new-board-member; sssd.k12.ca.us/members'),
  ('1b70d3d4-d3b6-4aa8-934e-91812be9ff08', '02c8d4a7-63ee-5965-9b37-121087b67380', '4c980590-e0cb-4750-8a3d-93b9d4cc20cf', 'Ken Chase', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'lavote.gov/docs/rrcc/Election-Info/11082018_final-list-cancelled-elections.pdf; scvnews.com/supes-ok-sulphur-springs-switch-to-even-year-elections'),
  ('b3349ce4-1d63-439f-be50-eb0ae9eac959', 'd7e65bfb-5cb4-545b-a961-3dba3531beaf', 'e2115084-6dbb-4980-b9b9-4bb73dc4de34', 'Lori MacDonald', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'lavote.gov/docs/rrcc/Election-Info/11082018_final-list-cancelled-elections.pdf; scvnews.com/supes-ok-sulphur-springs-switch-to-even-year-elections'),
  ('647be738-b2dd-4460-877d-c0ba8417c3fb', 'c3f6a27c-8462-5ddf-bbea-9000e33a3ce2', 'e97254ca-0f0b-4ff0-bb60-9b77e172d336', 'Adam Carranza', '2022-12-01', 'month', '2026-12-10', '2009-12-01', 'month', 'elected', 'mtviewschools.com/50769_3'),
  ('de3edbbe-e858-4a1e-a689-ab40bb89483e', 'be76a99b-a702-4318-9efd-a9e9e4790193', '93988d6c-984b-4fcc-8cde-91782d043a42', 'Cindy Wu', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'mtviewschools.com/50767_3; results.lavote.gov/text-results/4348'),
  ('7ef4e9c5-cae7-4dd0-a651-e7be0e410264', '71ba46a1-2bb4-5864-94d6-4547969b7fe3', '68c09645-ae1b-4ee1-a87b-77f65cf61bd0', 'Veronica Sifuentes', '2022-12-01', 'month', '2026-12-10', '2013-12-01', 'month', 'elected', 'mtviewschools.com/50770_3'),
  ('9567c7fc-8fce-40d2-9180-14cefde082b4', '2fd1dcb3-07dc-5960-a7cc-431fd32bf031', '3ce20735-fa5e-427c-b1ef-73d384ffcb12', 'Christian Diaz', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'mtviewschools.com/50767_3'),
  ('00df3089-87c8-4c15-bbdc-1393aba30219', '641c4da7-9ff4-5003-a7cc-a581d0948ff9', 'a4a55a7a-e6d1-4472-b511-d8996c548a43', 'Jacqueline Saldaña', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'mtviewschools.com/50768_3'),
  ('da853ec8-4d7a-42be-a419-c98a1197ca9d', '4eeda961-af9c-587c-a277-32a6d4f02a72', '57a3b9c7-a13a-4b41-9620-de61b7b713a2', 'Ernesto Smith', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'signalscv.com/2018/08/3-hopefuls-face-off-for-1-seat-on-board; lavote.gov/docs/rrcc/Election-Info/11082018_final-list-cancelled-elections.pdf'),
  ('a9600dbf-2466-4346-bad2-80f1ff665367', 'e0e73c33-420f-595a-ac95-de66ef20db1c', '4aeafc7c-9577-44ea-a75e-b5706eeba044', 'Isaiah Talley', '2024-12-01', 'month', NULL, '2016-09-06', 'day', 'appointed', 'newhallschooldistrict.com/governing-board-members; scvnews.com/2016/09/12/school-board-fills-vacancy-in-newhall-mcgrath-attendance-areas/'),
  ('2c87e1b5-fe57-41d8-a7a6-3c7b60f2d05a', 'a70b8120-b081-4826-8c6a-40bdd6229843', '7e64732e-8a05-4fa2-ad63-5d6b7dccc44e', 'Suzan Solomon', '2024-12-01', 'month', NULL, '2015-12-01', 'month', 'elected', 'lavote.gov/Documents/Election_Info/11032015-CancelledElections.pdf; newhallschooldistrict.com/governing-board-members'),
  ('46b38c05-97cf-424b-a715-60ba734a08da', 'f16e592f-c58c-40c0-823f-50586c8de021', '72470640-63ea-4123-ad26-96e563693fb3', 'Sue Maulucci', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4193; ballotpedia.org/Sue_Maulucci'),
  ('8707f79f-8c1d-4584-8c2c-b2bb0ff0d072', '43fc87d5-f714-4ab0-a914-af454f3ba1f4', '7c08fd4e-b457-4697-a671-4df4d2f368d7', 'Rachael Robles', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'caschoolnews.net/?p=38457'),
  ('a5ed6c7b-c3ce-4f70-afef-80dd1fb23d22', '51c20f32-f7e0-4940-9800-72875402a33c', '7e604fc1-4778-43fb-936a-98e37652717f', 'Maria Cruz', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4193; lavote.gov/Apps/CandidateList/Index?id=4193'),
  ('f05dae9e-3ac5-4951-9e17-acc28d9e4267', 'a040f87b-6e2a-4d8e-9724-96c22eca89a1', 'c32ba920-a4fb-4253-a954-8914cbb3cbba', 'Maria Caceres', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'caschoolnews.net/?p=38457'),
  ('8c6a0ac9-047d-463a-937a-c1c7bcb24577', '55ea6eb6-100c-5dc0-ae78-cb251a8f4e0e', '152bdf4e-6a6f-41af-a4fb-03c0a931bf67', 'Manuel Cantu', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'lavote.gov/Apps/CandidateList/Index?id=4324'),
  ('6ab38c7e-1dfe-44d1-9ab9-4e9a7dfb4d7c', '874f77fb-a495-4908-8dda-aae28a786275', '38cb6286-61e4-4e1d-94b3-020559b14666', 'Arturo Jimenez', '2024-12-11', 'day', NULL, '2020-12-01', 'month', 'elected', 'proudtobe.pusd.org/apps/pages/AboutUs'),
  ('b2477139-243d-4767-9c04-9f77e86362ac', '57bc4a9b-c03b-4339-9c40-b44ae5de2123', 'dbad2aa8-9e53-4d3c-9dd2-3836a5111b89', 'Roberta A. Perlman', '2022-12-14', 'day', '2026-12-10', '2018-12-01', 'month', 'elected', 'lavote.gov/docs/rrcc/Election-Info/11082018_final-list-cancelled-elections.pdf; ballotpedia.org/Roberta_A._Perlman'),
  ('f541b163-0fc3-466e-8ac5-6b605b4ece51', '21837220-a246-4076-b9d0-fe2847b577bf', 'b147c92b-c1fa-4257-a0a6-178153140a87', 'Cathey Graves', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'ballotpedia.org/Manhattan_Beach_Unified_School_District,_California,_elections'),
  ('a20419cc-cdea-4634-a822-7dcfebb832f1', 'd40a1ff0-1354-4095-89da-2e29e2bab349', '9c6c140f-e93e-4aec-a61d-2a1410f8882b', 'Layla Abou-Taleb', '2024-12-01', 'month', NULL, '2017-01-01', 'month', 'appointed', 'patch.com/california/diamondbar-walnut/layla-abou-taleb-joins-walnut-valley-unified-school-districts-board; wvusd.org/pdfs/Board%20Member%20Bios%202022.pdf'),
  ('75dfd15b-f566-425f-a8e2-7a70703773fc', 'be0686f9-51e1-45b4-a1dd-518e898492c5', '0d0f73a3-1352-49d2-b14d-61298934364c', 'Yi "Tony" Torng', '2022-12-01', 'month', '2026-12-10', '2013-12-01', 'month', 'elected', 'wvusd.org/pdfs/Board%20Member%20Bios%202022.pdf; wvusd.org/apps/pages/index.jsp?uREC_ID=54504&type=d&pREC_ID=2790359'),
  ('28a7545e-1972-49a5-8c48-176360e6e8ed', '31472d29-6c13-42fa-b6a9-1cf53b71e824', 'dc11c885-4491-494c-8b42-c7e3ff007418', 'Cynthia M. Ruiz', '2022-12-01', 'month', '2026-12-10', '2001-01-01', 'year', 'elected', 'wvusd.org/pdfs/Board%20Member%20Bios%202022.pdf; ballotpedia.org/Walnut_Valley_Unified_School_District,_California'),
  ('27b9bef7-54d1-41a0-8b9d-2d282f17165b', '442cb09c-c590-4eb8-9718-00967d719e52', 'cd71bd62-166e-4ae9-bd4d-8b24da11ec5a', 'Helen M. Hall', '2022-12-01', 'month', '2026-12-10', '1985-01-01', 'year', 'elected', 'wvusd.org/pdfs/Board%20Member%20Bios%202022.pdf; wvusd.org/pdfs/OutlookWINTER2026.pdf'),
  ('c7e429be-2ca9-49e2-a3c0-152de408053d', 'fca9a696-f3c7-4673-a9ec-4eb05ba74aa1', '04a87224-e1c1-4e2b-a28f-e7bca51d2ca8', 'Larry Redinger', '2024-12-01', 'month', NULL, '1989-01-01', 'year', 'elected', 'wvusd.org/pdfs/Board%20Member%20Bios%202022.pdf; ballotpedia.org/Walnut_Valley_Unified_School_District,_California'),
  ('ff919e44-e0b1-4741-ab3d-0d63a87f0f72', '85aa8840-af89-5c69-9e10-5aaceff28bd2', '4963373e-f993-457d-95ed-73e7ebcc9659', 'Nancy Smith', '2022-12-01', 'month', NULL, '2013-12-01', 'month', 'elected', 'ballotpedia.org/Nancy_K._Smith_(California); lavote.gov/documents/SVC/11052013_SVC.pdf'),
  ('451800ee-8520-48b8-a13b-bdac15d8d047', '96edb270-97e5-5187-8165-a73125ddecfc', '4cef11d5-f510-49a8-b766-99ae2f1f6023', 'Ralph Velador', '2022-12-01', 'month', NULL, '2017-02-03', 'day', 'appointed', 'agendaonline.net/public/Meeting.aspx?AgencyID=98&MeetingID=7306&AgencyTypeID=1&IsArchived=True; avdailynews.com/single-post/ralph-velador-seeks-re-election-to-palmdale-school-board-area-1'),
  ('5397d39a-8aee-48df-8f46-b4786d887373', '9cbad854-899a-57f8-90a0-129d94a45394', '89d975ff-b59d-434f-84c3-6e494e8f2827', 'Simone Zulu Diol', '2022-12-01', 'month', NULL, '2018-12-01', 'month', 'elected', 'results.lavote.gov/text-results/4348'),
  ('85f26636-6fd0-4a35-85dc-423218301b4d', 'a5a53805-85fe-5b01-8990-dcaab536afde', 'c9aca343-7ce5-47ac-b866-401177808a60', 'John Quintanilla', '2022-12-01', 'month', '2026-12-10', '2013-12-01', 'month', 'unknown', 'johnquintanilla.com/; agendaonline.net/public/Meeting.aspx?AgencyID=23&MeetingID=1680&AgencyTypeID=1&IsArchived=True'),
  ('7527f0d7-7e62-55eb-9b97-fa61bfc3b98b', 'dee8de05-2cab-50ca-aecb-0d66360676fd', '5892b691-3673-4f45-a84a-95360e544f74', 'Diane Benitez', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'unknown', 'lavote.gov/Apps/CandidateList/Index?id=4348'),
  ('2519c262-33a0-491c-9501-d7febd5bf6c6', '1a89b575-d545-5ded-ba93-ffbd439eaab4', 'd95134ae-e96c-4c6b-9b9c-79d70293cd16', 'Nancy Armenta', '2022-12-01', 'month', '2026-12-10', '2015-12-01', 'month', 'elected', 'ballotpedia.org/Rosemead_Elementary_School_District,_California; lavote.gov/documents/SVC/967_SVC.pdf'),
  ('7a3428e7-cb67-46a5-9677-233c7b942ac7', '33d6a647-d1e1-516a-bf84-2806857f86fb', 'b89000e1-2cfd-4436-8f91-3bfc3d880a24', 'Veronica Pena', '2024-12-01', 'month', NULL, '2017-12-01', 'month', 'unknown', 'results.lavote.gov/text-results/4324; aviacommunications.com/DocumentHosting/11186_Rosemead_SD_2019_GORB_SerA&B_(POS).pdf'),
  ('84c5d6a1-54c4-4d2b-ae6a-59f12dfce150', 'e9e76dc1-89b2-5022-9673-2324f398c892', '2dcad8b8-9ee1-4d45-a7f8-fe209a5b5c5b', 'Emilio Sosa', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'agendaonline.net/public/Meeting.aspx?AgencyID=81&MeetingID=29363&AgencyTypeID=1&IsArchived=True; losnietos.k12.ca.us/apps/pages/index.jsp?uREC_ID=36269&type=d'),
  ('a7b7d3af-7e6a-4588-abc7-c52400053232', '2340b80f-7e56-509a-a787-8bd5ee332293', 'cb78ccbb-5799-4c23-b115-19ba85eb9f68', 'Edith Marcel', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'losnietos.k12.ca.us/apps/pages/index.jsp?uREC_ID=36269&type=d'),
  ('feec1c65-39be-4eab-b972-7b2e054eaea6', '3d367052-95f5-47ed-bb65-f7f1f69fd9c8', '8015861b-6670-4b2a-88e2-52f2dbe4869d', 'Cheryl A. Shellhart', '2024-12-01', 'month', NULL, '2015-12-08', 'day', 'elected', 'agendaonline.net/public/Meeting.aspx?AgencyID=121&MeetingID=2995&AgencyTypeID=1&IsArchived=True; sgusd.k12.ca.us/apps/pages/index.jsp?uREC_ID=414118&type=d&pREC_ID=903765'),
  ('a9902dc7-8026-47d8-b297-f243431677e0', '803ee656-879e-438e-8ff6-072830ba2c86', '56a4a499-4bad-43c1-aec1-cf057d28c1df', 'Rochelle Kate Haas', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'sgusd.k12.ca.us/apps/pages/index.jsp?uREC_ID=414118&type=d&pREC_ID=903765'),
  ('595e4e95-5eac-4ced-9ba3-79d3a7c39d97', '3bb1823f-5de6-4196-884c-daf1c8cccc66', 'f0e7abbb-a84e-406f-ad61-95f628d7931e', 'Soo Yoo', '2022-12-01', 'month', '2026-12-10', '2017-12-01', 'month', 'elected', 'rafu.com/2022/11/results-for-asian-american-court-school-board-candidates/; loscerritosnews.net/2014/05/09/abc-school-board-adopts-new-district-voting-plan'),
  ('70d06178-7488-4e81-8c09-8b5a6ac52551', 'dc150a80-e4ab-4418-a09a-a341af6ac251', '517d662a-b1f1-4520-a238-6836ad6132b0', 'Ernie Nishii', '2022-12-01', 'month', '2026-12-10', '2017-12-01', 'month', 'unknown', 'abcusd.us/apps/news/article/2267917?categoryId=10851'),
  ('97cb9724-5fa3-4bfa-ac1d-ac9aee23ab0d', 'f2715154-935c-434b-aff6-8a18f28bacad', 'bf683e2a-de49-4d39-82ad-160ddf5a144e', 'Olga Rios', '2022-12-01', 'month', '2026-12-10', '2017-12-01', 'month', 'unknown', 'abcusd.us/apps/news/article/2267917?categoryId=10851'),
  ('f4d9f868-db4c-475f-bcf9-c1030656b290', 'dbcaba95-d9ff-4817-9606-3813cce03af0', 'ac074b13-a6cd-4cdd-a8bb-732705831ded', 'Francisco Noyola', '2024-12-01', 'month', NULL, '2023-07-01', 'day', 'appointed', 'abcusd.us/apps/news/article/1783855'),
  ('d673dbbc-47b5-41f5-b4c5-1a54b2feef2f', 'c8dace65-f8ae-5032-a2b7-4757a821a178', '0b061ca7-2e64-40b9-9139-1c69696e33fa', 'Laura Pearson', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'elected', 'lavote.gov/docs/rrcc/Election-Info/11082018_final-list-cancelled-elections.pdf; signalscv.com/2017/12/castaic-governing-board-elects-new-president-clerk'),
  ('729710b1-9a90-4c1e-8b4b-5e5ea53304af', '64e9a1d2-539e-5555-9a73-4cdf9c08baaa', 'b2437de5-371e-4267-8e27-a52fea10b4f4', 'Fred Malcomb', '2024-12-01', 'month', NULL, '2018-12-01', 'month', 'appointed', 'scvnews.com/castaic-union-school-district-names-new-board-member; lavote.gov/docs/rrcc/Election-Info/11082018_final-list-cancelled-elections.pdf'),
  ('f5a4bfa6-184e-49e8-9618-6c339fa9c3f2', 'd3243df7-a7b5-5f42-b277-c51b468e303e', '24ac71fa-37d0-40c9-82fe-80798ed322f9', 'Vincent Titiriga', '2024-12-01', 'month', '2026-12-10', '2023-06-08', 'day', 'appointed', 'scvnews.com/castaic-union-school-district-board-appoints-vincent-titiriga'),
  ('5bb14f72-c6f8-4e3d-a11b-00b233b30312', '02890a06-5e9e-550f-9812-1c2af9992041', '7b2630b1-3089-4763-95f6-0028855bb78e', 'Mayreen Burk', '2022-12-01', 'month', '2026-12-10', '2018-12-01', 'month', 'appointed', 'signalscv.com/2017/03/mayreen-burk-appointed-cusd-board; lavote.gov/docs/rrcc/Election-Info/11082018_final-list-cancelled-elections.pdf'),
  ('5af17e10-b7fb-4071-a935-8b12c6e84a87', '88c7fe00-467f-54ee-aa7e-ea051112a20a', '1c64db4b-b0d4-48ca-97b2-7dff60da8d68', 'Elias Alvarado', '2024-12-01', 'month', NULL, '2020-12-15', 'day', 'elected', 'files.smartsites.parentsquare.com/7760/12_-_december_15_2020_-_adopted_minutes_-_signed.pdf; lavote.gov/docs/rrcc/election-info/11032020_cancelled-elections.pdf'),
  ('b871fa71-23b3-4eec-8b10-13dad70b131a', 'c45d6990-0775-585e-8afe-21f6500e2557', '775ac075-6f24-44af-9d1c-4d5bf47ff81a', 'Jan Baird', '2024-12-01', 'month', NULL, '2020-12-15', 'day', 'elected', 'files.smartsites.parentsquare.com/7760/12_-_december_15_2020_-_adopted_minutes_-_signed.pdf; lavote.gov/docs/rrcc/election-info/11032020_cancelled-elections.pdf'),
  ('5e48aa34-ecdf-456b-830d-b4c1f522c115', 'ea58986b-933c-53f6-bfd2-f1e27c86166c', 'e7ff0db5-66ce-4d6c-a1cc-9ec3d6765727', 'Caro Jauregui', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'unknown', 'whittiercity.net/apps/pages/index.jsp?uREC_ID=687934&type=d&pREC_ID=1127514'),
  ('1ac3d6f3-a731-448c-9517-bc730f5a1377', 'd93d9671-cb6f-57b3-af0f-ae594d4d6a46', '483a3cf4-3238-4e00-92c4-5baff073d5b0', 'Carlos Aparicio', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'elected', 'ewcsd.org/apps/pages/index.jsp?uREC_ID=375044&type=d&pREC_ID=905887; lavote.gov/docs/rrcc/election-info/11032020_cancelled-elections.pdf'),
  ('3caeaa85-422a-4559-a0ba-ccaa30ebe3cf', 'dd13028e-833d-52bf-a0a0-9ee6a6a45621', 'b332c3a5-4c7c-4298-b6c5-8c86caab2f28', 'Elizabeth Leon', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'unknown', 'whittiercity.net/apps/pages/index.jsp?uREC_ID=687934&type=d&pREC_ID=1127514'),
  ('25722e8c-772f-48b3-ab79-8b226bb662d4', '509804f2-4813-5985-934b-c33e4eb9efbb', '8ba45b8c-7a8c-450d-ba35-251355996717', 'Wendy Carrera', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'unknown', 'ewcsd.org/apps/pages/index.jsp?uREC_ID=375044&type=d&pREC_ID=858952'),
  ('361cb4dd-f6e6-4d10-b772-1c36baf0c6b5', 'cf6803f5-a0ee-477b-a356-d913a4576567', '7ed2754a-a6e9-4f89-85df-b96e62d97062', 'Agnes P. Gonzalez', '2022-12-01', 'month', '2026-12-10', '2021-03-01', 'day', 'appointed', 'rowlandschools.org/apps/news/article/1399571'),
  ('6d74d24e-123b-4481-989c-7ebc22478a8a', '106ebd9c-c283-462e-9bad-d43a3a82e399', 'b27f241d-7b47-4cd7-b129-c7f5849a85b3', 'Erik Venegas', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'unknown', 'rowlandschools.org/apps/pages/index.jsp?uREC_ID=40406&type=d&pREC_ID=24078'),
  ('662daa30-10af-497e-8910-9a1973125e67', '979cee67-5f7f-4e00-946e-6bd6191e9f20', '29d6997a-ff17-49ae-828b-1b3a490b0df2', 'Katherine Cooper', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'unknown', 'saugususd.org/governing-board'),
  ('312d93b8-4f6a-4bbe-a76d-b21fb51c5bf9', '9c85286e-c5b9-5ac9-9981-ff29bcf9bb34', '88d344ca-2844-49f9-819b-7d75c63727b4', 'Matthew Watson', '2024-12-01', 'month', NULL, '2020-12-01', 'month', 'unknown', 'saugususd.org/governing-board'),
  ('c44b3d8b-18b2-5ff8-9765-4c8d21e28b1a', 'e009e833-974a-57ce-a7ee-32bd4f284181', 'bf5cbbae-7668-41b2-afab-93aa3edc12de', 'Christopher Trunkey', '2022-12-01', 'month', '2026-12-10', '2016-12-01', 'month', 'appointed', 'scvnews.com/susd-governing-board-approves-new-trustee-area-voting-plan; signalscv.com/2017/12/saugus-governing-board-elects-new-president-clerk'),
  ('f9c43152-347a-47d7-9c1a-531eb063903e', '9633065b-dfc5-59af-8cdd-49237080a670', '0ce33cd8-f26c-4ed9-a908-b248a6957669', 'Nohemi Ramirez', '2024-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'cvuhsd.org/apps/pages/index.jsp?uREC_ID=126499&type=d&pREC_ID=1844804'),
  ('ff691b1c-7d46-4051-abc5-6adcc2ab8a9a', '7ec8f79d-3f5b-5596-a72b-ae0e5e07501b', '0be52f95-96da-4386-9893-862869b8de6b', 'Steve DeMarzio', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/2011/school-district-report-2011.pdf; antelopevalleyonline.com/westside-union-board-race-set-for-nov-3-election/'),
  ('655e9d0a-99e4-43ae-89ef-1a81f0e13fb3', 'e169f9e9-8f81-52f6-94e1-ecf5f08ebeeb', 'a1d011ea-74dc-437c-a825-76b928596453', 'Elizabeth "Beth" Rivas', '2022-12-01', 'month', '2026-12-10', NULL, 'unknown', 'appointed', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/school_district_report_2007.pdf; elections.cdn.sos.ca.gov/county-city-school-district-election-results/2013/school-district-report-2013.pdf'),
  ('80257788-d2ef-42d4-bb92-e78b253d6d6b', '45f994cd-5c96-4f2a-9fb6-187d4f41dc00', 'b327b3f6-0e62-4f39-a8f0-299b1308551c', 'Neil Goldman', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'ballotpedia.org/Wiseburn_Elementary_School_District,_California'),
  ('0ad519b3-d3cd-456a-91a9-72cf80aa70a0', '222398b8-6bb0-489a-97c2-e39e6f01cc51', '867b3591-b493-4d17-b153-54346e96e2d0', 'Roger Bañuelos', '2022-12-01', 'month', '2026-12-10', NULL, 'unknown', 'unknown', 'elementconsultinginc.com/roger-banuelos-maom; ballotpedia.org/Wiseburn_Elementary_School_District,_California'),
  ('ca07c80b-348c-4c88-81be-10ab5ccdc53b', '7c05cca9-0453-4414-bd38-d9afba3f830c', 'ba2504c9-1597-4fe4-9ef0-f57797013ed0', 'Michelle Legaspi', '2024-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'see evidence file'),
  ('405e8520-7f2c-4a64-8ffe-10363d8ecef1', 'f0d1e10d-4b28-41b6-b511-a4df7091ada2', '99f69b1b-6cc0-4abc-920b-6ea607de34e0', 'Nelson Martinez', '2022-12-01', 'month', '2026-12-10', NULL, 'unknown', 'appointed', 'elections.cdn.sos.ca.gov/county-city-school-district-election-results/school_district_report_2005.pdf; ballotpedia.org/Wiseburn_Elementary_School_District,_California'),
  ('f453dafd-739e-40fe-9641-900a0d2d8dfb', '1a98aa19-6dc0-5a11-8ebd-3a252517f21b', 'e154b2cc-226a-4502-899e-0e75a31cebcd', 'Jennifer Cole', '2022-12-01', 'month', '2026-12-10', NULL, 'unknown', 'appointed', 'hbcsd.org/apps/pages/index.jsp?uREC_ID=2165923&type=d&pREC_ID=2175118'),
  ('0938cb35-28b6-4feb-b945-bf18544e04d8', '14382e97-4b6f-5ab4-9bc2-2483927ca70e', '53b16005-3453-4cf3-a1ba-5b9f5f81103d', 'Cristina Chiappe', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'lavote.gov/documents/nov-4-2003-consolidated-elections-candidate-handbook.pdf; lavote.gov:443/documents/final-list-of-qualified-candidates-.pdf'),
  ('d0bbd636-7ab3-486a-be75-30299ca20319', '40f14ef7-a963-5f9d-8724-c2e1369437fc', 'f934b182-f716-4242-9793-f36873b61b49', 'Rudy Martinez', '2022-12-01', 'month', '2026-12-10', NULL, 'unknown', 'unknown', 'lavote.gov/documents/nov-8-2005-special-statewide-consolidated-elections-candidate-handbook.pdf; lavote.gov/Documents/Election_Info/11052013_final_list_of_qualified_candidates_to_appear_on_the_ballot.pdf'),
  ('20b43be0-c702-45d7-9e32-8419330b6f1c', 'f3a53b20-c624-5e4b-98eb-74198f15039b', '81739ba6-5c5f-43ba-9cd0-e7b8d7f724fd', 'Patricia Edwards', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'gormanschool.com/apps/pages/index.jsp?uREC_ID=4436036&type=d&pREC_ID=2677245; lavote.gov/docs/rrcc/election-info/11032020_cancelled-elections.pdf'),
  ('c70db79c-30f1-4f19-a6e4-cfef5eada2d3', '7cf4f305-0105-5a66-8ea6-6714424cc23d', '7b212f5d-d23f-427f-8b50-bf49ac205ea2', 'Adim Morales', '2024-12-01', 'month', NULL, NULL, 'unknown', 'appointed', 'results.lavote.gov/text-results/4193; lavote.gov/Apps/CandidateList/Index?id=4324'),
  ('24d66a4c-5fce-401c-a3ca-896d79765be0', 'e35d9352-c929-553c-bfde-4e1994cb2c10', 'f1103a0d-d468-4eb9-ba0d-8aee773241d2', 'Angela Fajardo', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'results.lavote.gov/text-results/967; results.lavote.gov/text-results/4193'),
  ('2ef6db4b-6db6-420d-986d-eb217f37771f', '5cea1999-7a2b-5791-9e50-f2ea8b108216', 'ed86fe90-1e06-4ba3-aa5b-3db8e50a2b3e', 'Ronald Esquivel', '2024-12-01', 'month', NULL, NULL, 'unknown', 'unknown', 'ballotpedia.org/Rosemead_Elementary_School_District,_California; agendaonline.net/public/Meeting.aspx?AgencyID=23&MeetingID=1680&AgencyTypeID=1&IsArchived=True');

CREATE TEMP TABLE ca_0834_turn (office_id uuid, term_id uuid, old_pid uuid, old_name text, last_day date, how_ended text, new_pid uuid, new_name text,
  first_name text, last_name text, start_date date, how_started text, src text, is_new boolean) ON COMMIT DROP;
INSERT INTO ca_0834_turn VALUES
  ('bbf7a911-83f9-4777-885e-c5e45e416970', '27fbe38c-356a-46c5-a3ff-f867843c20b1', 'af0ff33b-75ce-4d02-892d-a0b262cf0478', 'Ana Vasudeo', '2026-06-30', 'resigned', 'b5962c4c-62dd-5499-b80a-0a07105751eb', 'Beatriz Leyva-Cutler', 'Beatriz', 'Leyva-Cutler', '2026-08-19', 'appointed', 'appointed 2026-08-19 to serve to November 2028 (berkeleyside.org 2026-08-20; berkeleyhighjacket.com 2026)', true),
  ('94f99d68-90cf-4492-ac80-bd37da2ba080', '2c4edd9d-4586-488e-823e-5232908d0f22', '9c031e03-97ef-4e95-a431-ba0a998216aa', 'Mike Chang', '2026-12-10', 'term_expired', 'bde5ac2d-42bc-5a78-83a9-c778049d8083', 'Sandy Park', 'Sandy', 'Park', '2026-12-11', 'elected', 'elected 2026-11-03 without opposition (berkeleyside.org 2026-08-19); legal term start (Educ. Code 5017), oath report not read', true),
  ('768fe8f2-0fca-4152-8f79-a5e22e5b967b', 'be8560d2-cf9d-4789-8d20-d576af9a06e1', '296eeaa7-23a2-40f4-b029-ac64c3918723', 'Brian Wheatley', '2026-12-10', 'term_expired', '108124af-7c42-59cb-a9a4-dcb410b5fb7b', 'Mary J. Grunthaner', 'Mary', 'Grunthaner', '2026-12-11', 'elected', 'won Trustee Area 4 on 2026-11-03 with 59.2% (kqed.org Santa Clara County results, certified count 2026-12-07); legal term start (Educ. Code 5017), oath report not read', true),
  ('cd4a957e-078e-46a8-99fb-416c99694745', '74176e34-e7a8-4cb7-9035-258e3008b52e', 'd0c29a3a-e8ed-43f3-8c61-af527f4e1838', 'Humberto Alvarez', '2026-12-10', 'term_expired', '2c91ad94-6559-51a7-bf49-6dd6259565f4', 'Gail Troncoso', 'Gail', 'Troncoso', '2026-12-11', 'elected', 'Trustee Area 2, term to December 2030 (dsusd.us board members page, read 2026-12-29); legal term start (Educ. Code 5017), oath report not read', true),
  ('e264fa58-7548-533d-a403-a0ccbdda86b4', '087631a9-ad67-4a53-a099-a66c140db668', '5f76110b-eb6c-59b4-8c6a-c97e8722cc05', 'Sonja Shaw', '2026-12-10', 'term_expired', '330b2e9b-733b-55b1-b9ec-23ca3942445b', 'Frank E. Gerdine', 'Frank', 'Gerdine', '2026-12-11', 'elected', 'Trustee Area 3 (chino.k12.ca.us board page, read 2026-12-29); legal term start (Educ. Code 5017), oath report not read', true),
  ('aa7fe2be-adc7-5066-a3d2-1f4273a8a35b', '0096382d-02d1-446f-bf6e-130a62bba347', '443b36be-c877-561b-9128-e8406050297a', 'Shaun Smith', '2026-12-10', 'term_expired', 'dea8e58c-5776-55aa-98d2-4ffcc6862f79', 'Meagan Lichthart', 'Meagan', 'Lichthart', '2026-12-11', 'elected', 'Trustee Area 4 (chino.k12.ca.us board page, read 2026-12-29); legal term start (Educ. Code 5017), oath report not read', true),
  ('6a982003-e3f1-4cfc-9eaa-122197e0e444', '4a875c29-067e-45a0-a325-091496a265a3', 'c7eb0f8d-c993-4da8-96aa-54295cf9c74a', 'Cody Petterson', '2026-12-06', 'term_expired', '41ea1ae0-75e6-5de3-a42d-8a156f39aaf4', 'Hayden Gore', 'Hayden', 'Gore', '2026-12-07', 'elected', 'sworn in 2026-12-07 for District C (sandiegounified.org news releases)', true),
  ('39373ded-83ca-4b4b-be60-9142f0b91fe7', 'c9d1cd23-bde2-45ba-b58b-dfc3879ffe23', '6c43482f-7ede-443a-aa87-072d1c555eb6', 'Alfonso Morales', '2026-12-17', 'term_expired', 'caa5896e-d726-4337-8b1f-8c899a65e18d', 'Alma Ruby Andrade', 'Alma', 'Andrade', '2026-12-18', 'elected', 'elected 2026-11-03 (results.lavote.gov/text-results/4348); sworn in 2026-12-18 (app.govly.com/public/signals/281656, meeting summary)', false),
  ('447f4b0e-5ace-4d59-85c5-8c4740c207d7', '7d16f654-5a92-4afa-9062-c6f6d77bf603', '7a78f35a-26ea-4d75-9192-d4299ee8efdf', 'Julian Del Real-Calleros', '2026-12-17', 'defeated', '54af3fe5-c0ba-44ef-ae63-a2c360a3f88c', 'Martina Rodriguez', 'Martina', 'Rodriguez', '2026-12-18', 'elected', 'elected 2026-11-03 (results.lavote.gov/text-results/4348); sworn in 2026-12-18 (app.govly.com/public/signals/281656, meeting summary)', false);

CREATE TEMP TABLE ca_0834_close (office_id uuid, term_id uuid, politician_id uuid, full_name text, old_district_id uuid, how_ended text, src text) ON COMMIT DROP;
INSERT INTO ca_0834_close VALUES
  ('11449005-ea66-42a7-9ec0-67cf22a5d3f0', '00ddd2a6-10c8-49e8-b4e5-d70467f9c241', 'b850d1d7-d65f-4fdb-8b8d-7e5d1725e60f', 'Ken Pfalzgraf', '1b42ce1d-8c8b-4d43-872a-8553750e42d9', 'redistricted', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person now holds Trustee Area 1'),
  ('4b9673ab-608b-48f2-b689-2ad0654d6dcb', '3740f82a-6393-44fc-9b19-507dc3e7b63b', '51d0499a-39c9-4a2c-89ee-888a417af7f6', 'William Mayes', '1b42ce1d-8c8b-4d43-872a-8553750e42d9', 'term_expired', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person holds no area seat (LA County results, 2026-11-03)'),
  ('29388a67-eae8-431e-9810-0bd8e1964ee1', 'df318012-5bdf-458e-a328-a14a82669f4f', 'e1b27b2b-f039-5e7c-b2b1-9668e37963e7', 'Alma Rodriguez', '8284e4ee-0e06-4e68-a3c0-324287cb2987', 'redistricted', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person now holds Trustee Area 2'),
  ('0d85c456-cdb5-41f3-9ab3-1d736f3fb1fc', 'cee2127c-0841-47ee-9a3b-5fcf1f876d04', '7d6c98b7-a053-55ec-b206-5fdd9d29bebd', 'Andrew Ramirez', '8284e4ee-0e06-4e68-a3c0-324287cb2987', 'term_expired', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person holds no area seat (LA County results, 2026-11-03)'),
  ('08f51570-8f4c-45a8-9588-c05f1baedf04', 'aab1d62f-eb09-40ff-992d-deeaa0c59284', 'c8730086-8ef0-586d-9b72-4c0a791edf3c', 'Blanca Nava', '8284e4ee-0e06-4e68-a3c0-324287cb2987', 'redistricted', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person now holds Trustee Area 1'),
  ('3cfe2b97-34f4-43e5-9eca-2b4bb66c7de6', '784952c9-ad72-439f-9eb7-2fb06b999836', 'b672f397-7296-4d8d-be03-a8067da640c1', 'Carlos Cerdan', '326c8a25-a126-4786-a260-dabab62f799e', 'redistricted', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person now holds a trustee area'),
  ('8cab742a-77b0-4fca-b43b-505b283b6fb2', 'afb8eda8-4956-4473-ab16-950f21d4c897', '4a3eceeb-f4b1-4b2a-80ed-d52fe3747401', 'Jennifer Gutierrez', '326c8a25-a126-4786-a260-dabab62f799e', 'redistricted', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person now holds a trustee area'),
  ('99fbf9a9-800c-4058-a73a-40d77857c56a', 'b8ff47dc-7cd4-4631-872d-09770db49eea', '227ea46f-a314-4953-bd5b-1898eb4450fa', 'Marisol Madrigal Uribe', '326c8a25-a126-4786-a260-dabab62f799e', 'term_expired', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person holds no area seat (LA County results, 2026-11-03)'),
  ('ff919e44-e0b1-4741-ab3d-0d63a87f0f72', '4963373e-f993-457d-95ed-73e7ebcc9659', '85aa8840-af89-5c69-9e10-5aaceff28bd2', 'Nancy Smith', '31158298-a215-47ef-8176-6d750e8e0d85', 'defeated', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person holds no area seat (LA County results, 2026-11-03)'),
  ('451800ee-8520-48b8-a13b-bdac15d8d047', '4cef11d5-f510-49a8-b766-99ae2f1f6023', '96edb270-97e5-5187-8165-a73125ddecfc', 'Ralph Velador', '31158298-a215-47ef-8176-6d750e8e0d85', 'redistricted', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person now holds Trustee Area 1'),
  ('5397d39a-8aee-48df-8f46-b4786d887373', '89d975ff-b59d-434f-84c3-6e494e8f2827', '9cbad854-899a-57f8-90a0-129d94a45394', 'Simone Zulu Diol', '31158298-a215-47ef-8176-6d750e8e0d85', 'defeated', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person holds no area seat (LA County results, 2026-11-03)'),
  ('96cf11f2-0525-4a10-a6a4-707cd849726f', '326ff945-9474-4ec4-845f-0e740ab722ae', '425e5c91-1aaa-42ab-96db-f510e5080a88', 'Alicia Anderson', 'a356e21f-f212-406b-8804-f1cff42f6641', 'term_expired', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person holds no area seat (LA County results, 2026-11-03)'),
  ('3d5f3d28-af12-4148-8a65-8c5be30b0f92', 'f059d8ac-efbb-44da-bd08-86091aeb6c29', '36460189-7e2c-411f-b6fd-81287a04971b', 'Sonia Olmos', 'a356e21f-f212-406b-8804-f1cff42f6641', 'redistricted', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person now holds a trustee area'),
  ('c4fc2217-2a98-40bd-bc5c-5950aa120f92', 'af1fdf4d-fd18-432f-8521-bc79ad4a369e', 'c2bd1ea5-7b05-4f71-834d-df4ba87b8174', 'Yesenia Cuarenta', 'a356e21f-f212-406b-8804-f1cff42f6641', 'redistricted', 'the at-large seat ended 2026-12-11 with the change to trustee areas; the person now holds Trustee Area 4');

CREATE TEMP TABLE ca_0834_fend (term_id uuid, office_id uuid, full_name text, old_end date, new_end date, because_of text) ON COMMIT DROP;
INSERT INTO ca_0834_fend VALUES
  ('cf49487f-dd6a-44d7-82c3-86af935cd387', '80c39228-87bf-48aa-91db-2765145a51c8', 'Dorothy Taylor-Moore', '2026-07-20', '2022-06-30', 'Denzell Perry'),
  ('a4aa80c4-e4fa-44b8-bfd0-21bb319ca122', 'e614a674-96b3-4293-9ad4-c5a3f57e19c0', 'Danna Perez', '2024-04-15', '2019-12-31', 'Micah Ali'),
  ('1135aea1-6c91-45e4-83b3-3228992d5c6e', 'c4fc2217-2a98-40bd-bc5c-5950aa120f92', 'Dennis Trujillo', '2022-12-13', '2018-11-30', 'Yesenia Cuarenta'),
  ('6c7b9294-12a3-432e-8658-8f6f2679ad8e', '3d5f3d28-af12-4148-8a65-8c5be30b0f92', 'Maria Avalos', '2022-12-13', '2018-12-09', 'Sonia Olmos'),
  ('7d5f878c-8d1c-465c-8e73-16ebfb11b940', '5f7f2d2e-d47f-4900-9b56-5cd3526c4483', 'Sergio Garcia', '2024-11-30', '2020-11-30', 'Jaime Lopez'),
  ('65cdb173-3aed-470d-8b58-f5975cd00ca1', '709daeb2-6941-45b4-b50e-a2c8b037e6e0', 'Joe Torres', '2024-11-30', '2023-07-17', 'Josefina E. Canchola'),
  ('7da1c84a-c053-4c17-bc4e-3dcb34d984bb', '00bad385-8e19-4073-ac73-7b67066feb3c', 'Samuel Lee', '2024-12-16', '2020-11-30', 'Stephanie Serrano'),
  ('36e3f3e0-f5ac-43da-916c-55ba9dbd1188', '8c0ef3e2-34f3-4558-bb53-177578938ae9', 'Lorenzo Munoz', '2024-11-30', '2020-11-30', 'Joe Magallanes'),
  ('0135508c-8a66-4705-a57f-de3d70fcadcc', '7646091b-eed4-4cfd-8e58-5457dc88a2c6', 'Joe Panganiban', '2024-11-30', '2014-01-31', 'Michael Flowers'),
  ('edc9c125-2aa2-4fef-98b2-a364025aa009', '0b2ed3ff-b492-4063-829c-3f61c132197a', 'Ben Kay', '2022-11-30', '2018-11-30', 'Rose Lopez'),
  ('542ca7b9-7eff-4015-9986-d9b31a17037b', '4528def6-508b-41e6-83c4-ec3bc8ea57b6', 'Cynthia Moran', '2024-11-30', '2020-11-30', 'Juanita Cruz'),
  ('d9e320de-a58a-4db9-a9d0-43b6bdd3378f', 'dc4660e2-981c-4fc1-93ba-4248acea61e9', 'Anthony Medina', '2024-12-12', '2020-11-30', 'Liliana Magana'),
  ('da26cfd0-4ad9-4c1d-811e-deca80d91331', 'e3bf77b8-b85e-4d75-8d92-d82f7df7adfd', 'Paul Shelton', '2024-12-12', '2020-06-08', 'Elizabeth Cabrera'),
  ('48aa274f-c735-48a0-989c-79c172c51a9e', '99fbf9a9-800c-4058-a73a-40d77857c56a', 'Lorraine Abundis', '2022-12-13', '2018-11-30', 'Marisol Madrigal Uribe'),
  ('49cde59f-2ea8-4a9c-a8e9-ef893c68e755', '8cab742a-77b0-4fca-b43b-505b283b6fb2', 'Vicky Martinez', '2022-12-13', '2018-11-30', 'Jennifer Gutierrez'),
  ('0fd7daf4-8635-4acf-ac39-309b87d595c1', '4b9673ab-608b-48f2-b689-2ad0654d6dcb', 'Michael Drewry', '2024-12-18', '2024-02-29', 'William Mayes'),
  ('755faab8-a367-442f-a9d1-5e2e8fabb973', 'abf18c03-9e18-4d18-89ed-cf158b73aaff', 'Linda Aranda', '2024-12-18', '2023-08-16', 'Jorge De Jesus'),
  ('7a54f4aa-4153-4fbb-b4e5-53e10ca8b8ec', '11449005-ea66-42a7-9ec0-67cf22a5d3f0', 'James Hicks', '2022-12-14', '2016-11-30', 'Ken Pfalzgraf'),
  ('b42141ff-bd26-407c-a6a2-09329cdecfa0', 'c5b098ac-9659-4a59-9a20-93ada26b5142', 'James Clark', '2024-12-18', '2021-05-31', 'Brianna Taksony'),
  ('b16e9af5-f374-4cbf-961d-2be813161306', '6245bff0-ee6a-4991-8792-09a35ad63290', 'Javier Gonzalez', '2022-11-30', '2009-11-30', 'Hugo Rojas'),
  ('de82e4f4-753c-40c9-ac7d-94b3a082fcd9', '90db7b74-576a-44fb-acda-b0b9009e7c70', 'Sonia Campos', '2022-11-30', '2018-11-30', 'Estefany A. Castañeda'),
  ('ef48daeb-e414-4c4e-86bf-e4642428cfb0', '04a7b55a-c3ef-4c88-ae34-ffc7d9e0a465', 'Sandy Derrick', '2022-11-30', '2005-11-30', 'John Curiel'),
  ('95cf0d90-d239-4b39-a20c-575663c09b69', '9fb32ef4-90c9-4f38-b371-3d821168cc39', 'Joseph Crawford', '2024-11-30', '2019-05-31', 'Christopher Grado'),
  ('69396113-1dd8-4986-91a5-4d6d3ffb7398', 'c61efa65-95cf-4b35-a6bb-2e7f4d4cef41', 'Kelly Kizer', '2022-11-30', '2017-01-31', 'Jennifer Navarro'),
  ('a46042d4-e12a-4ad3-8be7-a29191972361', '656c7e5d-2376-487b-a671-f9460ad5554e', 'Trina Stringer', '2024-11-30', '2015-11-30', 'Joseph "Joe" Pincetich'),
  ('405d5abc-563d-4af6-83bb-a8cd2dd63d9e', '9e40b010-5d00-4d3e-a553-92d4e5752c9b', 'Linh Nguyen', '2022-11-30', '2013-11-30', 'Shelley Ryan'),
  ('dfa1e31c-b0c7-4bd1-b4d0-f8145c936919', '4b1895c4-923d-449c-b12e-c0c6e890671f', 'Marcella Hovey', '2022-11-30', '2001-11-30', 'C. Joseph Chang'),
  ('977e80aa-4a55-4b72-a8ae-1c45f591078a', 'c2997ce8-9e67-45d6-9e97-8f7d6f32b2f4', 'Tom Regan', '2024-11-30', '2022-11-30', 'Francesca Gill'),
  ('0c508367-77f9-4f78-a711-2979a8976d8f', 'e008fc2c-e56f-4e88-b67d-1fc83317264e', 'Diego Cardenas', '2022-11-30', '2019-12-31', 'Esther Mejia'),
  ('ae64d6d5-8f2d-446d-851d-85851b78d787', 'f44419bb-a327-4679-8ae2-e4e6d418bfb0', 'Gloria Negrete-Mendoza', '2024-11-30', '2020-11-30', 'Arlene Perez'),
  ('71949f31-eba1-42ce-b10c-d21e82757050', '84ad8de7-8128-43f7-97fe-ce93175210db', 'Tim Tran', '2023-12-31', '2020-07-09', 'Shirley Yee'),
  ('03aecac3-2727-4d91-80fc-be986f4f6304', 'a837645a-e737-4f4c-b7da-a7fe73525694', 'Elizabeth Mensah', '2025-12-31', '2017-07-10', 'Leigh Chavez'),
  ('5d2d40af-76b9-4694-904e-aebb53c29016', '4ae07329-dd5d-4002-ab7c-0ecd61219cd1', 'Ed Chung', '2023-12-31', '2020-07-09', 'Raymond Cheung'),
  ('b29997eb-5fae-45ff-9e29-b751c41320be', '9884ac4c-b91c-4d35-863d-cbf6a3f12912', 'Rosemarie Lopez', '2024-11-30', '2015-11-30', 'David Siegrist'),
  ('c910576e-0fe0-4059-a508-aa02f2e4de7e', '93f28691-c942-4e32-905f-d26afcdaaa4f', 'Yvette Jimenez', '2024-11-30', '2014-12-31', 'Jennifer Cobian'),
  ('a5907cb9-c313-4dbc-a17c-b6b6609c9944', '28cb63a8-3dda-4e9b-a0ea-bbaeecd9930b', 'Alma Guerrero', '2022-11-30', '2018-11-30', 'Lisette Mendez Garcia'),
  ('3cf93dd0-cdb6-4206-a29c-dfab6bd9a67d', 'e9994d5a-8b43-48e4-96f6-0643116b41c2', 'Ana Ponce', '2024-11-30', '2024-04-21', 'Cesar Peralta'),
  ('acc37a2f-c203-4e11-bf37-fbc0c7fef23e', 'd1493023-2c03-4438-851e-c6481ad447bd', 'Antonio Castro', '2024-11-30', '2019-01-23', 'Vicente Bravo'),
  ('090e1196-0782-4c9b-b2a0-9bb20e2a4aa5', 'f8f587c9-336e-4864-8b36-71db45c14736', 'Lisa Williams', '2022-11-30', '2009-11-30', 'Eugene Krank'),
  ('ac94919c-d316-4f61-a62b-a3987bc6b724', 'f55cad21-3c07-4fd0-aeb6-e1b5cc4bec6b', 'James Moore', '2022-11-30', '2012-01-31', 'Luciano Aguilar'),
  ('10ad6235-89df-4abf-969d-4a93bd5b6240', '3287bd08-7cd4-4ea5-a918-e8a48f157e20', 'Susan Herbers', '2024-12-15', '2020-11-30', 'Jose J. Rodriguez'),
  ('001d9e92-daca-4455-9774-99a6393c9bdc', '5f5279d7-be5c-4a32-b35d-3cadb64346d8', 'Barbara Ige', '2024-12-15', '2018-12-10', 'Giovanna Perez-Saab'),
  ('4bb2d016-36ff-41af-a307-3c46fe35b978', 'e88ca57e-d1ce-4f3b-a84b-43b2dc979910', 'Nila Aikin', '2022-12-12', '2004-12-31', 'Nancy A. Swenson'),
  ('82716934-d814-477c-8a96-076bc5b1c8e9', '59f1b46b-dc9d-40ee-8e6b-2633bb8daa5c', 'Guillermo Gutierrez', '2024-11-30', '2015-11-30', 'Veronica Castillo'),
  ('7ed05720-3897-4d46-9a6c-76a1409c2924', '8100c81e-d4c3-425d-9b7e-0aea417f7f32', 'Jon Haraguchi', '2024-11-30', '2020-11-30', 'Caroline Anderson'),
  ('d2be810e-f158-47d6-bcb8-7421cfcb2087', '9852f4a3-238c-4743-9aa6-f92add97da48', 'Brian Riddick', '2024-11-30', '2020-11-30', 'Josh Epstein'),
  ('5e2afbcf-5a64-4066-9f69-34a36fadb9ce', '06396e01-acee-4074-99c9-ff684e4d8f54', 'Diana Carey', '2022-11-30', '2013-12-09', 'Dan Jeffries'),
  ('a2067a42-bc79-4eef-9f98-f0d661193680', 'a1ea0687-c03d-4131-9754-4692794b92c1', 'Maria Huerta', '2024-11-30', '2020-11-30', 'Dena Florez'),
  ('132b5255-025a-43ee-81f6-9579157cdaa5', '5d779697-2865-4047-a919-acee7f27c180', 'John Piazza', '2022-11-30', '2018-11-30', 'Patrice Stanzione'),
  ('ca9293d1-c325-4e9f-841a-8201f524b823', 'b520fb0f-ef88-4093-af34-1bd9ad455d7d', 'Maria Escobedo', '2024-11-30', '2014-12-31', 'Margaret Evans'),
  ('6193da02-b87e-4be7-97f5-c29dd89f4a48', 'c259cf32-6f5e-4a23-97a6-cfa7d0076f6f', 'Guillermo Vega Jr.', '2024-11-30', '2022-11-30', 'Ernesto Castillo'),
  ('c913fe91-25cb-4ebd-b83d-082eabbb11bd', '71c94a18-a6ac-45a3-8ded-d4045efe5f5e', 'Lyn Behrens', '2024-11-30', '2020-11-30', 'Doug Otto'),
  ('03463682-d616-4574-9e0c-d6c8af9a27db', '099eecaf-9190-4e83-878b-8aba5a695749', 'Diana Hernandez', '2022-11-30', '2018-11-30', 'Bonnie J. Coronado'),
  ('eaa0a39a-adc7-44c3-9b26-8bf207d1e247', '050ab901-607b-424f-86f5-5fe01ad8d869', 'Robert Sherrill', '2024-11-30', '2020-11-30', 'Cathy Burris'),
  ('829bfe3f-67da-4c28-aeeb-00201180a99b', '466a3b7d-0caa-4f9d-8405-708804d2cfa4', 'Paula Maybury', '2022-11-30', '2018-11-30', 'Ann M. Phillips'),
  ('5bdb4283-4a2f-4751-a965-db399eb2a4a7', '39028c31-c6fa-4734-a78a-d38c135f959d', 'Barry Zorthian', '2022-11-30', '2013-11-30', 'Angela Cutbill'),
  ('d416fba7-a3b7-456b-abf1-fb8aecaa0063', 'bb531826-b719-4159-b5c8-42735da3c49b', 'Shira Katz', '2022-11-30', '2013-11-30', 'Dallas Lawrence'),
  ('de9bd119-a0c4-4b95-8f56-d1e4a73cbfcc', '4575b279-838e-469c-aa7c-4b460511c7d7', 'Guadalupe Romero', '2024-11-30', '2015-11-30', 'Keith Giles'),
  ('ceee8d16-4425-450a-ad18-3bee192b924b', '150bfc08-2f73-4ce5-99df-3c7020dabbd8', 'Laquita Moore', '2024-11-30', '2015-11-30', 'Greg Tepe'),
  ('c4fe848e-053b-46b5-9abf-edc3e7213279', 'd1b6166b-c7b5-440e-8251-9d41af22244b', 'Dave Horner', '2024-11-30', '2020-11-30', 'Dieema A. Wheaton'),
  ('a92dc792-c45a-43e0-8326-64f0701fe53b', '98464401-cad8-452f-9203-8c295fd8663c', 'Christian Thomas', '2022-11-30', '2018-11-30', 'Tracey I. Miller-Zarneke'),
  ('ad180d4e-744e-4c3c-ae66-aa210fe945c3', '5dfb2199-213c-4bb4-9fa2-c7d416b7ec0a', 'Rosie Ferree', '2023-02-28', '2019-04-22', 'Raymur Flinn'),
  ('6cf2e59e-4b19-4aa6-b007-e560e163bae0', '9f284e0d-e86b-4aa0-bd7d-3c82bc09bbd7', 'Maggie McLaughlin', '2025-02-28', '2021-04-26', 'Dan Elder'),
  ('d4c12438-f5bf-409d-bc84-5d2fd9ae84e1', 'e420988a-7b15-4a7f-bfbd-99135faad785', 'Eric Sheridan', '2025-02-28', '2021-04-26', 'Rachel Silverman Nemeth'),
  ('9705a3d8-73d4-4feb-a2d1-86aac0395142', '447f4b0e-5ace-4d59-85c5-8c4740c207d7', 'George Gamboa', '2022-11-30', '2020-12-31', 'Julian Del Real-Calleros'),
  ('7dc58a88-64ac-4cec-8a32-46dbb4391516', 'e336d32f-53a4-40bb-a393-17e6398c2ef1', 'Raul Saldana', '2024-11-30', '2020-11-30', 'Alma Carina Castro'),
  ('83734f8b-3e39-43eb-b68d-194cb8bf8c0d', 'b0e2f393-870c-4615-8dde-3fef6f72f1ae', 'Jose Ro', '2024-11-30', '2002-12-31', 'Maria G. Lopez'),
  ('15772b69-5cfe-412f-9265-acc1e01c9873', '39373ded-83ca-4b4b-be60-9142f0b91fe7', 'Alma Carina Larrazolo', '2022-11-30', '2004-12-31', 'Alfonso Morales'),
  ('984da669-18ec-45d8-a276-4ca644b4680b', '04f8783a-3549-4b04-a486-63c77d5c1b13', 'Carlos Cuevas', '2022-11-30', '2018-11-30', 'Angeles Gonzalez'),
  ('4a5fd7d8-7ee9-4dbc-a425-3a68d1cdd61e', 'd98af431-8750-4bae-8aa2-8958e6140f78', 'Cindy Byelich', '2024-11-30', '2021-05-16', 'Ami Gandhi'),
  ('93e6a9f3-2b7d-4111-b1cb-d1d9b5629f55', '1148a626-5f57-4909-821a-00c495523c8f', 'Mary Chadwick', '2024-11-30', '2015-11-30', 'Shelley Weinstein'),
  ('18e4f96d-81f6-4cb5-8d39-6652dd3ed0b4', '2c7f54da-7532-4e50-8e1d-569862aa67d2', 'Danielle Zefferino', '2024-11-30', '2015-11-30', 'Denis DeFigueiredo'),
  ('e1a3ebf5-6aa6-43f1-8de8-9dbf84fa9b34', 'ec1e490c-6ce7-4b7a-924c-be2fa974cc7a', 'Marty Steckel', '2022-11-30', '2020-06-16', 'Paola Jellings'),
  ('ca8c1b81-1353-4cd7-85d7-a7730043ea8d', '1b70d3d4-d3b6-4aa8-934e-91812be9ff08', 'Melissa Linton', '2022-11-30', '2018-11-30', 'Ken Chase'),
  ('84a04e44-9747-4179-b301-e97248ad717d', 'b3349ce4-1d63-439f-be50-eb0ae9eac959', 'Judy Fearing', '2022-11-30', '2018-11-30', 'Lori MacDonald'),
  ('fbf08df7-9a6c-4e7e-899e-9252d8e942be', '647be738-b2dd-4460-877d-c0ba8417c3fb', 'Maria Beasley', '2022-11-30', '2009-11-30', 'Adam Carranza'),
  ('4983284a-24c1-4eea-98bb-50c974c576da', 'de3edbbe-e858-4a1e-a689-ab40bb89483e', 'Rosario Guzman', '2022-11-30', '2018-11-30', 'Cindy Wu'),
  ('30503204-4aba-4fa9-9d1d-78ed25aa0af0', '7ef4e9c5-cae7-4dd0-a651-e7be0e410264', 'Steve Pena', '2022-11-30', '2013-11-30', 'Veronica Sifuentes'),
  ('7b3230cf-1726-48cb-9fab-3da25c46fde9', '9567c7fc-8fce-40d2-9180-14cefde082b4', 'Karla Ruiz', '2024-11-30', '2015-11-30', 'Christian Diaz'),
  ('86478dd3-c673-48b3-98cd-e7e9b193e3dd', '00df3089-87c8-4c15-bbdc-1393aba30219', 'David Aguirre', '2024-11-30', '2015-11-30', 'Jacqueline Saldaña'),
  ('298efa34-bada-434b-af50-987cb90ded9c', 'da853ec8-4d7a-42be-a419-c98a1197ca9d', 'Janet Zappone', '2022-11-30', '2018-11-30', 'Ernesto Smith'),
  ('84aa6478-c973-4626-897f-b21574f90e64', 'a9600dbf-2466-4346-bad2-80f1ff665367', 'Jeff Hearn', '2024-11-30', '2016-09-05', 'Isaiah Talley'),
  ('6627b786-a7ae-4878-8942-ce9c00bb2ead', '2c87e1b5-fe57-41d8-a7a6-3c7b60f2d05a', 'Lindsey Cardenas', '2024-11-30', '2015-11-30', 'Suzan Solomon'),
  ('636ada09-c2c7-4723-adcf-b5bc901cb515', '46b38c05-97cf-424b-a715-60ba734a08da', 'Amy Rottschafer', '2024-11-30', '2020-11-30', 'Sue Maulucci'),
  ('0cd9d62f-48fd-4c9c-9bf1-73009b063f84', '8707f79f-8c1d-4584-8c2c-b2bb0ff0d072', 'Cheryl Cox', '2022-11-30', '2018-11-30', 'Rachael Robles'),
  ('d454fd7b-0aa5-4eef-b85f-16afd96ac61a', 'a5ed6c7b-c3ce-4f70-afef-80dd1fb23d22', 'John Garcia', '2024-11-30', '2020-11-30', 'Maria Cruz'),
  ('f41dcd03-a2a1-4b33-a670-3ce4e8f5396e', 'f05dae9e-3ac5-4951-9e17-acc28d9e4267', 'Sam Payán', '2024-11-30', '2020-11-30', 'Maria Caceres'),
  ('e8fe7ce3-c274-4ea0-adfd-720cb2e9a81a', '8c6a0ac9-047d-463a-937a-c1c7bcb24577', 'Claudia Hernandez', '2024-11-30', '2020-11-30', 'Manuel Cantu'),
  ('268f2e02-4129-44a3-99ff-d2d1949bcdb3', '6ab38c7e-1dfe-44d1-9ab9-4e9a7dfb4d7c', 'Evelyne Aquilar', '2024-12-10', '2020-11-30', 'Arturo Jimenez'),
  ('fbad8aba-7c2d-4b75-83a3-16616ce136b9', 'b2477139-243d-4767-9c04-9f77e86362ac', 'Isabel Cruz', '2022-12-13', '2018-11-30', 'Roberta A. Perlman'),
  ('8f465241-1a10-4eba-9911-10943bc4b18e', 'a20419cc-cdea-4634-a822-7dcfebb832f1', 'John Castellano', '2024-11-30', '2016-12-31', 'Layla Abou-Taleb'),
  ('d74a0db7-dd97-4873-b7ac-ef7a7621085c', '75dfd15b-f566-425f-a8e2-7a70703773fc', 'Wenling Chin', '2022-11-30', '2013-11-30', 'Yi "Tony" Torng'),
  ('5e03768a-d55c-42f8-aba9-d6a2387688eb', '28a7545e-1972-49a5-8c48-176360e6e8ed', 'Nathan Donato', '2022-11-30', '2000-12-31', 'Cynthia M. Ruiz'),
  ('909ceb3c-51da-4660-b127-e0a762feac1b', '27b9bef7-54d1-41a0-8b9d-2d282f17165b', 'Noy Palacios', '2022-11-30', '1984-12-31', 'Helen M. Hall'),
  ('18461e7e-7205-491c-89a0-0b1d11cbae91', 'c7e429be-2ca9-49e2-a3c0-152de408053d', 'Cindy Ruelas', '2024-11-30', '1988-12-31', 'Larry Redinger'),
  ('90d8b26e-2da8-4ad3-9e2b-71e25859b232', 'ff919e44-e0b1-4741-ab3d-0d63a87f0f72', 'Stephanie Davis', '2022-11-30', '2013-11-30', 'Nancy Smith'),
  ('f07469f0-2bd6-458f-beba-fbe46c42e692', '451800ee-8520-48b8-a13b-bdac15d8d047', 'Claudia Valenzuela', '2022-11-30', '2017-02-02', 'Ralph Velador'),
  ('2cb0993f-ff92-45ea-a152-c1c2a1f1fee9', '5397d39a-8aee-48df-8f46-b4786d887373', 'Yvonne Ghandchi', '2022-11-30', '2018-11-30', 'Simone Zulu Diol'),
  ('1a204190-5f95-4927-a4d0-e3d35f853c36', '85f26636-6fd0-4a35-85dc-423218301b4d', 'Tara Ly', '2022-11-30', '2013-11-30', 'John Quintanilla'),
  ('77d1a11b-df4f-4f20-a95f-eae6cb23430b', '2519c262-33a0-491c-9501-d7febd5bf6c6', 'Sandra Herrera', '2022-11-30', '2015-11-30', 'Nancy Armenta'),
  ('2e9f57cf-a24e-44d2-bd14-7febea190a4d', '7a3428e7-cb67-46a5-9677-233c7b942ac7', 'Jay Imperial', '2024-11-30', '2017-11-30', 'Veronica Pena'),
  ('6fb7d20c-39e8-4696-bc06-f83c8ea2ca9e', '84c5d6a1-54c4-4d2b-ae6a-59f12dfce150', 'Maria Carmona', '2024-11-30', '2020-11-30', 'Emilio Sosa'),
  ('5a627732-c674-405d-8db9-f7e71cf1418b', 'a7b7d3af-7e6a-4588-abc7-c52400053232', 'Saul Zavala', '2024-11-30', '2020-11-30', 'Edith Marcel'),
  ('f0c50b8d-87b2-47d4-9be7-6801dbe9ed13', 'feec1c65-39be-4eab-b972-7b2e054eaea6', 'Nora Martinez', '2024-11-30', '2015-12-07', 'Cheryl A. Shellhart'),
  ('2b380ab1-9ceb-4ae6-8fa3-370b00f32648', 'a9902dc7-8026-47d8-b297-f243431677e0', 'Estela Sanchez-Torres', '2022-11-30', '2018-11-30', 'Rochelle Kate Haas'),
  ('defa4aba-2f48-4beb-a3f1-335ab2ba26b4', '595e4e95-5eac-4ced-9ba3-79d3a7c39d97', 'Mike Seck', '2022-11-30', '2017-11-30', 'Soo Yoo'),
  ('85b097c5-5aff-48f6-a921-3610fbe2077e', '97cb9724-5fa3-4bfa-ac1d-ac9aee23ab0d', 'Ramona Anand', '2022-11-30', '2017-11-30', 'Olga Rios'),
  ('a828e13a-0e4d-4ab8-b2ea-42192e4d043d', 'f4d9f868-db4c-475f-bcf9-c1030656b290', 'Olimpia Miranda', '2024-11-30', '2023-06-30', 'Francisco Noyola'),
  ('3af94df5-f4ae-4255-a127-d45356ac82a9', 'd673dbbc-47b5-41f5-b4c5-1a54b2feef2f', 'Mindi Lauro', '2022-11-30', '2018-11-30', 'Laura Pearson'),
  ('042f9ab6-1237-46cb-9d4a-730cb5cb3a18', '729710b1-9a90-4c1e-8b4b-5e5ea53304af', 'Lisa Zellhart', '2024-11-30', '2018-11-30', 'Fred Malcomb'),
  ('00161d25-9ce3-4df5-852a-b43a9b75907f', '5bb14f72-c6f8-4e3d-a11b-00b233b30312', 'Kimberly Tresvant', '2022-11-30', '2018-11-30', 'Mayreen Burk'),
  ('3d495a41-3190-44ad-ad6a-4b341682fb01', '5af17e10-b7fb-4071-a935-8b12c6e84a87', 'Norma Lopez', '2024-11-30', '2020-12-14', 'Elias Alvarado'),
  ('b0feb918-01d9-4416-9616-73d7ca85168d', 'b871fa71-23b3-4eec-8b10-13dad70b131a', 'Gloria Ornelas', '2024-11-30', '2020-12-14', 'Jan Baird'),
  ('af0e3d64-cb33-4270-a42f-30bb5835e890', '5e48aa34-ecdf-456b-830d-b4c1f522c115', 'Felipe Moran', '2024-11-30', '2020-11-30', 'Caro Jauregui'),
  ('8ae66d52-5198-4d13-ac79-5b4865db6d88', '1ac3d6f3-a731-448c-9517-bc730f5a1377', 'Patty Pacheco', '2024-11-30', '2020-11-30', 'Carlos Aparicio'),
  ('41ffbe71-8d1d-42bc-95d1-3f0d3a3a87d2', '3caeaa85-422a-4559-a0ba-ccaa30ebe3cf', 'Mary Pinkney', '2024-11-30', '2020-11-30', 'Elizabeth Leon'),
  ('807a9a18-e9e9-4b07-8d2f-bf06a77c8321', '25722e8c-772f-48b3-ab79-8b226bb662d4', 'Suzy Moore', '2024-11-30', '2020-11-30', 'Wendy Carrera'),
  ('f346676c-7809-44ab-88b8-d6a6898ee4e6', '361cb4dd-f6e6-4d10-b772-1c36baf0c6b5', 'Jeff Mata', '2022-11-30', '2021-02-28', 'Agnes P. Gonzalez'),
  ('688b4516-b7c5-4d8b-9703-d9094f87046b', '6d74d24e-123b-4481-989c-7ebc22478a8a', 'Marilyn Solorzano', '2024-11-30', '2020-11-30', 'Erik Venegas'),
  ('d6d814fb-e57b-457d-9500-1c9b0598e379', '662daa30-10af-497e-8910-9a1973125e67', 'Steve Summy', '2024-11-30', '2020-11-30', 'Katherine Cooper'),
  ('d68dc406-c860-4bfc-8214-8f71abc4c0d9', '312d93b8-4f6a-4bbe-a76d-b21fb51c5bf9', 'Lance Christensen', '2024-11-30', '2020-11-30', 'Matthew Watson'),
  ('973ae030-3ff9-4456-b1a8-a0a4f21d4ca9', '65b806b7-2f52-4ef5-8f77-bc29aad76133', 'Svetlana Shagalov', '2024-11-30', '2010-12-31', 'Noah Margo'),
  ('a0bc4ed6-88f6-4ae7-b158-43372aa16df8', '5dd8c56d-f760-4802-ab72-8b9fa009c823', 'Joanna Robinson', '2022-11-30', '2013-11-30', 'Jennifer Cochran');

CREATE TEMP TABLE ca_0834_fmove (term_id uuid, old_office_id uuid, full_name text, term_end date, new_office_id uuid, because_of text) ON COMMIT DROP;
INSERT INTO ca_0834_fmove VALUES
  ('2233d5c0-1a17-4de7-baab-3f51600e2b6f', 'f9c43152-347a-47d7-9c1a-531eb063903e', 'Natasha Henderson', '2024-11-30', '778b60f6-088c-5cdf-9ff4-f525cd8f6f47', 'Nohemi Ramirez'),
  ('2799876e-8cc2-4ca7-aa91-5b4fadac4500', 'ff691b1c-7d46-4051-abc5-6adcc2ab8a9a', 'Cassie Thomas', '2024-11-30', '3c23a77f-20bf-5bfb-9de4-05d545df99ff', 'Steve DeMarzio'),
  ('0e32b675-79a5-4ab6-afb9-f622d730e58c', '655e9d0a-99e4-43ae-89ef-1a81f0e13fb3', 'Gloria Corrales', '2022-11-30', '56807c2d-c72f-5c5d-a335-b242b866af96', 'Elizabeth "Beth" Rivas'),
  ('bf60c027-ab24-43d5-86ee-60a7df7aa291', '80257788-d2ef-42d4-bb92-e78b253d6d6b', 'Patricia Ollie', '2024-11-30', '7159ceeb-6cd1-5ef3-91c7-304a13823f1f', 'Neil Goldman'),
  ('e2db793a-2b55-4c26-8e93-ab761940a554', '0ad519b3-d3cd-456a-91a9-72cf80aa70a0', 'Anastasia Flores', '2022-11-30', 'e6b40ab4-6282-5133-8633-1ebb6e083c13', 'Roger Bañuelos'),
  ('e2c57e86-4485-4d8c-b5eb-8f34ff55f044', 'ca07c80b-348c-4c88-81be-10ab5ccdc53b', 'Jody Dean', '2024-11-30', '5d5467ef-c095-59e8-831b-5702a514e1a3', 'Michelle Legaspi'),
  ('87b0504d-929d-48ea-bc72-02c7d66cb224', '405e8520-7f2c-4a64-8ffe-10363d8ecef1', 'Matt Addington', '2022-11-30', '9a72d0ca-aad9-5658-baca-fd5465cc89ab', 'Nelson Martinez'),
  ('bdab221a-023c-4dca-a2e2-b5418cf8672c', 'f453dafd-739e-40fe-9641-900a0d2d8dfb', 'Joanna Ruelas', '2022-11-30', 'fb889444-9818-5474-9c68-f01e742caae0', 'Jennifer Cole'),
  ('343e8317-b079-4f75-91c6-126d1aec793b', '0938cb35-28b6-4feb-b945-bf18544e04d8', 'Maria Felix', '2024-11-30', '6ee3583c-8429-5e6a-8ef8-349fab88fb31', 'Cristina Chiappe'),
  ('73a8046c-de36-42c4-b9fb-a45028adfc5f', 'd0bbd636-7ab3-486a-be75-30299ca20319', 'Monica Torres', '2022-11-30', 'b283aa5e-4d29-5127-970c-0f4803ffcd4f', 'Rudy Martinez'),
  ('e2ab7d78-b491-44dc-9017-74b07fadc705', '20b43be0-c702-45d7-9e32-8419330b6f1c', 'Anna Wren', '2024-11-30', 'de648471-ecb3-58e6-b960-a71635c7c9af', 'Patricia Edwards'),
  ('cbb4c662-945c-413c-90a4-02fa73c70610', 'c70db79c-30f1-4f19-a6e4-cfef5eada2d3', 'Robert Pulley', '2024-11-30', 'e64778db-8cb7-5b80-a53a-e2c617a45d99', 'Adim Morales'),
  ('026e2539-ac5b-4c0b-b005-86ab0794bf48', '24d66a4c-5fce-401c-a3ca-896d79765be0', 'Alberto Guerrero', '2024-11-30', '4591ed34-92dd-5b12-b6c7-4c88e2d1fbf6', 'Angela Fajardo'),
  ('75739ab2-dde3-4bdb-81a3-4a17b0d9fdff', '2ef6db4b-6db6-420d-986d-eb217f37771f', 'Teresa Pimentel', '2024-11-30', 'f96a5eb5-ac47-5adc-8ed8-5cd2117ceb1d', 'Ronald Esquivel');

CREATE TEMP TABLE ca_0834_real (term_id uuid, old_office_id uuid, full_name text, new_office_id uuid) ON COMMIT DROP;
INSERT INTO ca_0834_real VALUES
  ('78eeeb0c-964a-4c29-b633-31f3241c80e0', '51265d6b-e523-417f-9ec7-965b5effcb8c', 'Noah Margo', '65b806b7-2f52-4ef5-8f77-bc29aad76133'),
  ('2bc3e34f-0aec-485b-992f-efd46a92b35a', 'f541b163-0fc3-466e-8ac5-6b605b4ece51', 'Jennifer Cochran', '5dd8c56d-f760-4802-ab72-8b9fa009c823');

CREATE TEMP TABLE ca_0834_people ON COMMIT DROP AS
SELECT politician_id FROM ca_0834_starts UNION SELECT politician_id FROM ca_0834_early UNION SELECT politician_id FROM ca_0834_close
UNION SELECT old_pid FROM ca_0834_turn UNION SELECT new_pid FROM ca_0834_turn
UNION SELECT t.politician_id FROM essentials.office_terms t WHERE t.id IN (SELECT term_id FROM ca_0834_real UNION SELECT term_id FROM ca_0834_fend UNION SELECT term_id FROM ca_0834_fmove);

-- P1: every row is the one the plan was built on.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0834_starts UNION ALL SELECT * FROM ca_0834_early) pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id
         AND t.term_start IS NOT DISTINCT FROM pl.old_start AND t.start_precision = pl.old_precision AND t.term_end IS NOT DISTINCT FROM pl.old_end
    JOIN essentials.politicians p ON p.id = pl.politician_id AND p.full_name = pl.full_name;
  IF n <> 233 THEN RAISE EXCEPTION 'CA_0834 P1: % of 233 terms are as planned', n; END IF;
  -- the seat is held by the same person, and no other row of theirs touches the first one we hold
  SELECT count(*) INTO n FROM ca_0834_early pl
   WHERE EXISTS (SELECT 1 FROM essentials.office_terms e WHERE e.office_id = pl.office_id AND e.politician_id = pl.politician_id AND e.id <> pl.term_id
                  AND (e.term_start IS NULL OR e.term_start < pl.cur_start) AND (e.term_end IS NULL OR e.term_end >= pl.cur_start - 60));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0834 P1: % people already have service just before the planned row', n; END IF;
  SELECT count(*) INTO n FROM ca_0834_turn pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.old_pid AND t.term_end IS NULL
    JOIN essentials.politicians p ON p.id = pl.old_pid AND p.full_name = pl.old_name JOIN essentials.offices o ON o.id = pl.office_id AND NOT o.is_vacant
   WHERE CASE WHEN pl.is_new THEN NOT EXISTS (SELECT 1 FROM essentials.politicians np WHERE np.id = pl.new_pid OR lower(np.full_name) = lower(pl.new_name))
              ELSE EXISTS (SELECT 1 FROM essentials.politicians np WHERE np.id = pl.new_pid AND np.full_name = pl.new_name AND np.is_active) END;
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0834 P1: % of 9 changing seats are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0834_close pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.politician_id = pl.politician_id AND t.term_end IS NULL
    JOIN essentials.offices o ON o.id = pl.office_id AND o.district_id = pl.old_district_id AND o.title = 'Board Member (At-Large)';
  IF n <> 14 THEN RAISE EXCEPTION 'CA_0834 P1: % of 14 at-large seats are as planned', n; END IF;
  SELECT count(*) INTO n FROM (SELECT term_id, office_id, full_name, old_end FROM ca_0834_fend UNION ALL SELECT term_id, old_office_id, full_name, term_end FROM ca_0834_fmove) pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.term_start IS NULL AND t.term_end = pl.old_end AND t.source ~ '[|] unverified CA_01(56|59) '
    JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = pl.full_name AND NOT p.is_active;
  IF n <> 137 THEN RAISE EXCEPTION 'CA_0834 P1: % of 137 untraced rows are as planned', n; END IF;
  SELECT count(*) INTO n FROM ca_0834_real pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.old_office_id
    JOIN essentials.offices a ON a.id = pl.old_office_id JOIN essentials.offices b ON b.id = pl.new_office_id AND b.chamber_id = a.chamber_id AND b.district_id = a.district_id;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0834 P1: % of 2 former members are as planned', n; END IF;
END $$;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source)
SELECT new_pid, new_name, first_name, last_name, true, src || ' (CA_0834)' FROM ca_0834_turn WHERE is_new;

-- @incumbency-decision: gated — dates starts, adds past service, changes 9 seats and closes 14 at-large terms; the guard compares every race row of all these people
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
   AND rc.politician_id IN (SELECT politician_id FROM ca_0834_people);


UPDATE essentials.office_terms t
   SET term_start = pl.new_start, start_precision = pl.new_precision,
       source = t.source || ' | CA_0834: start was ' || coalesce(pl.old_start::text || ' (' || pl.old_precision || ')', 'NULL') || '; ' || pl.evidence
  FROM ca_0834_starts pl WHERE t.id = pl.term_id;

UPDATE essentials.office_terms t SET term_end = pl.new_end,
       source = t.source || ' | CA_0834: end was ' || pl.old_end || ' (a guess); ' || pl.because_of || ' held the seat by then'
  FROM ca_0834_fend pl WHERE t.id = pl.term_id;

INSERT INTO essentials.offices (id, chamber_id, district_id, title, representing_state, representing_city, description, seats, normalized_position_name,
  partisan_type, is_appointed_position, is_vacant, faces_retention_vote, voting_powers)
SELECT pl.new_office_id, o.chamber_id, NULL, 'Board Member (unverified past record)', o.representing_state, o.representing_city,
       'CA_0834: holds one past record that nobody could confirm. Not a current seat. Kept for its history.', o.seats, o.normalized_position_name,
       o.partisan_type, o.is_appointed_position, false, false, 'full'
  FROM ca_0834_fmove pl JOIN essentials.offices o ON o.id = pl.old_office_id;
UPDATE essentials.office_terms t SET office_id = pl.new_office_id,
       source = t.source || ' | CA_0834: moved from office ' || pl.old_office_id || ', where ' || pl.because_of || ' was already serving'
  FROM ca_0834_fmove pl WHERE t.id = pl.term_id;
UPDATE essentials.office_terms t SET office_id = pl.new_office_id,
       source = t.source || ' | CA_0834: moved from office ' || pl.old_office_id || ', another at-large seat of the same board'
  FROM ca_0834_real pl WHERE t.id = pl.term_id;

INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source)
SELECT office_id, politician_id, first_start, cur_start - 1, first_precision, how_started, 'term_expired',
       'CA_0834: ' || CASE WHEN first_start IS NULL THEN 'served before the next row, first day not found; ' ELSE '' END || evidence FROM ca_0834_early;

UPDATE essentials.office_terms t SET term_end = pl.last_day, how_ended = pl.how_ended, source = t.source || ' | CA_0834: succeeded by ' || pl.new_name || ', ' || pl.src
  FROM ca_0834_turn pl WHERE t.id = pl.term_id;
SELECT essentials.seat_officeholder(office_id, new_pid, start_date, 'CA_0834: ' || src, how_started, 'day') FROM ca_0834_turn;

UPDATE essentials.office_terms t SET term_end = '2026-12-10', how_ended = pl.how_ended, source = t.source || ' | CA_0834: ' || pl.src
  FROM ca_0834_close pl WHERE t.id = pl.term_id;
UPDATE essentials.offices o SET district_id = NULL, description = 'At-large seat that ended on 2026-12-11, when the board changed to trustee areas. Kept for its history.'
  FROM ca_0834_close pl WHERE o.id = pl.office_id;
UPDATE essentials.districts SET num_officials = 2 WHERE id IN ('326c8a25-a126-4786-a260-dabab62f799e', '1b42ce1d-8c8b-4d43-872a-8553750e42d9') AND num_officials = 5;

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM ca_0834_people;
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
  SELECT count(*) INTO n FROM ca_0834_starts pl JOIN essentials.office_terms t ON t.id = pl.term_id AND t.term_start = pl.new_start AND t.start_precision = pl.new_precision;
  IF n <> 78 THEN RAISE EXCEPTION 'CA_0834 P2: % of 78 starts are set', n; END IF;
  SELECT count(*) INTO n FROM ca_0834_early pl JOIN essentials.office_terms e ON e.office_id = pl.office_id AND e.politician_id = pl.politician_id
     AND e.term_start IS NOT DISTINCT FROM pl.first_start AND e.term_end = pl.cur_start - 1 AND e.source LIKE 'CA_0834: %';
  IF n <> 155 THEN RAISE EXCEPTION 'CA_0834 P2: % of 155 earlier rows are in place', n; END IF;
  SELECT count(*) INTO n FROM (SELECT * FROM ca_0834_starts UNION ALL SELECT * FROM ca_0834_early) pl
    JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.politician_id;
  IF n <> 215 THEN RAISE EXCEPTION 'CA_0834 P2: % staying members still hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0834_turn pl JOIN essentials.office_current_holder och ON och.office_id = pl.office_id AND och.politician_id = pl.new_pid AND och.term_start = pl.start_date;
  IF n <> 9 THEN RAISE EXCEPTION 'CA_0834 P2: % of 9 newcomers hold their seat', n; END IF;
  SELECT count(*) INTO n FROM ca_0834_close pl JOIN essentials.offices o ON o.id = pl.office_id AND o.district_id IS NULL
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.office_id = pl.office_id AND och.politician_id IS NOT NULL);
  IF n <> 14 THEN RAISE EXCEPTION 'CA_0834 P2: % of 14 at-large seats are retired', n; END IF;
  SELECT count(*) INTO n FROM essentials.districts d WHERE d.id IN ('326c8a25-a126-4786-a260-dabab62f799e', '1b42ce1d-8c8b-4d43-872a-8553750e42d9') AND d.num_officials = 2
     AND 2 = (SELECT count(*) FROM essentials.offices o JOIN essentials.office_current_holder och ON och.office_id = o.id AND och.politician_id IS NOT NULL WHERE o.district_id = d.id);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0834 P2: % of 2 shrunken at-large districts have two members', n; END IF;
  SELECT count(*) INTO n FROM (SELECT term_id, office_id FROM ca_0834_fend UNION ALL SELECT term_id, new_office_id FROM ca_0834_fmove UNION ALL SELECT term_id, new_office_id FROM ca_0834_real) pl
    JOIN essentials.office_terms t ON t.id = pl.term_id AND t.office_id = pl.office_id AND t.source LIKE '%| CA_0834: %';
  IF n <> 139 THEN RAISE EXCEPTION 'CA_0834 P2: % of 139 past rows are where we mean them', n; END IF;
END $$;

COMMIT;
