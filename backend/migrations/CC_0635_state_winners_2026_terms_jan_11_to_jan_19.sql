-- CC_0635 — state offices won 2026-11-03: terms that begin 2027-01-11 to 2027-01-19 (IL OH OK KS GA SC TN PA, Iowa governor).
--
-- NOT YET APPLIED. ▶ APPLY BEFORE 2027-01-11 UTC (4pm Pacific the day before). P1 refuses it from that day on.
-- 30 seats: 10 re-elected, 20 change hands. Seats change by date; nobody on screen moves when this runs.
--
-- WINNERS: the results recorded for the 2026-11-03 general election; "called", not certified. If a canvass reverses one, find
-- the term with source LIKE '%CC_0635'. DATES: each law or notice was opened and read on 2026-12-29; quoted in cc0635_rule.
-- GEORGIA rests on a published ceremony date, not a fixed legal day: check it again on 2027-01-11. Its two utility seats are left out.
-- KNOWN GAPS, NOT CHANGED: Blackburn (U.S. Senate), McLaurin (GA Senate 14) and Tanya F. Miller (GA House 62) stay shown in their old
--   seats too until a sourced end is recorded.
--
-- OLD VALUES: every closed term is pinned by id in cc0635_plan; each had term_end NULL (P2). how_ended is only filled where NULL.
-- ROLLBACK: delete the office_terms rows whose source ends 'CC_0635'; set term_end NULL on the pinned terms (and how_ended
--   NULL); delete the office_swearing_in rows whose notes = 'CC_0635'.
--
-- @profile-decision: follow-up — 20 newcomers; no default photo: Allison Russo, Amy Acton, Brad Boles, Cindy Byrd, David Stumbo, Jon Echols, Katherine Juhan-Arnold, Keisha Bottoms, Keisha Sean Waites, Lydia Powell, Margaret Croke, Mike Mazzei, Nikki Porcher, Penny Brown Reynolds, Rob Sand, T. W. Shannon. Office contact details are owed for all of them
-- @incumbency-decision: no-effect — the election day 2026-11-03 stays covered by the same term for every person: old terms close
-- on 2026-11-30 or later, and every new term starts after the election

BEGIN;

CREATE TEMP TABLE cc0635_rule (k text PRIMARY KEY, term_start date, isodow int, basis text, authority text, src text) ON COMMIT DROP;
INSERT INTO cc0635_rule VALUES
  ('il', DATE '2027-01-11', 1, 'statute', 'Ill. Const. art. V § 2: executive officers hold office "for four years beginning on the second Monday of January after their election"', 'https://www.ilga.gov/commission/lrb/con5.htm'),
  ('oh', DATE '2027-01-11', 1, 'statute', 'Ohio Const. art. III § 2: officers hold office "for four years commencing on the second Monday of January, 1959", and so every fourth year after', 'https://codes.ohio.gov/ohio-constitution/section-3.2'),
  ('ok', DATE '2027-01-11', 1, 'statute', 'Okla. Const. art. VI § 4 (executives: "four (4) years from the second Monday of January next after their election"); 51 O.S. § 1 (all other elected officers: "the second Monday of January next succeeding their election")', 'https://oksenate.gov/sites/default/files/2022-05/oc6.pdf ; https://www.oklegislature.gov/OK_Statutes/CompleteTitles/os51.pdf ; State Election Board 2025 terms of office list'),
  ('ks', DATE '2027-01-11', 1, 'statute', 'K.S.A. 25-313(a): the regular term of state officers "shall begin on the second Monday in January next after the election, except as otherwise provided by law"', 'https://ksrevisor.gov/statutes/chapters/ch25/025_003_0013.html'),
  ('ga', DATE '2027-01-12', 2, 'published', 'State of Georgia transition page: the governor-elect is scheduled to take the oath "on January 12, 2027, marking the beginning of her term", with the lieutenant governor-elect and other statewide constitutional officers at the same ceremony. O.C.G.A. § 45-12-2 leaves the day in the session''s first week to a joint resolution', 'https://georgia.gov/georgias-2027-government-transition'),
  ('iaG', DATE '2027-01-12', 2, 'statute', 'Iowa Const. art. IV § 15: the terms of the governor and lieutenant governor "shall commence on the Tuesday after the second Monday of January next after their election"', 'https://www.legis.iowa.gov/docs/publications/ICNST/current.pdf'),
  ('sc', DATE '2027-01-13', 3, 'statute', 'S.C. Const. art. IV § 4: the governor''s term begins "at noon on the first Wednesday following the second Tuesday in January next after his election"; art. VI § 7 makes the other officers'' terms "coterminous with that of the Governor"', 'https://www.scstatehouse.gov/scconstitution/SCConstitution.pdf'),
  ('tn', DATE '2027-01-16', 6, 'statute', 'Tenn. Code Ann. § 8-1-101, as stated in HJR 29 of the 105th General Assembly: the governor takes the oath "on the first Saturday following the fourteenth day of January next following his election"', 'https://publications.tnsosfiles.com/acts/105/resolutions/hjr0029.pdf'),
  ('pa', DATE '2027-01-19', 2, 'statute', 'Pa. Const. art. IV §§ 3 and 4: the governor holds office "during four years from the third Tuesday of January next ensuing his election", the lieutenant governor "for the same term"', 'https://www.legis.state.pa.us/WU01/LI/LI/CT/HTM/00/00.004..HTM');

CREATE TEMP TABLE cc0635_plan (k text, office_id uuid PRIMARY KEY, title text, old_term_id uuid, holder_id uuid, holder text,
  winner_id uuid UNIQUE, winner text, race_id uuid) ON COMMIT DROP;
INSERT INTO cc0635_plan VALUES
  ('il', '33e4c5d9-da0d-4d4d-a429-a52620887bc6', 'Attorney General', '0a5923a5-7a3a-46e3-a13b-4e0a34e1a073',
   'dcf335bf-ca4f-4878-8ef6-616380ff19db', 'Kwame Raoul', 'dcf335bf-ca4f-4878-8ef6-616380ff19db', 'Kwame Raoul', '13998c2a-e5fd-44df-8b95-3888504790dc'),
  ('il', 'ca0810a0-1937-418a-b9b1-ff5ac8f05dd0', 'Comptroller', 'e93ec129-577b-4dfa-995a-fcae6fa97eca',
   'f9863d2d-7ec3-4f4b-8eff-723d2729971f', 'Susana A. Mendoza', 'ea55f2af-a2e5-4918-8650-09f77a24fbac', 'Margaret Croke', '242a4580-4ee0-447d-ac90-6d6359e198b9'),
  ('il', 'b8fa5cdf-e0e4-47b3-abe7-b46e03e55c43', 'Governor', '184f27c3-8de1-49e7-bf56-d17d9e478fa7',
   '557dc739-3701-443c-ab97-7d9c5c3d40db', 'JB Pritzker', '557dc739-3701-443c-ab97-7d9c5c3d40db', 'JB Pritzker', '4ccf70ad-a9f3-4ec6-a411-8f15ca54516f'),
  ('il', 'be10035e-21ec-4288-8130-14a8b5cba72b', 'Secretary of State', '1ce94249-f335-456f-9309-c73f77d9022e',
   '65df6ce5-a824-4b24-a0a9-d031e3631272', 'Alexi Giannoulias', '65df6ce5-a824-4b24-a0a9-d031e3631272', 'Alexi Giannoulias', 'b9c0cff6-adab-422a-82e9-785a3b8246e7'),
  ('il', 'a6350acc-729d-4d62-ba15-4538422631b2', 'Treasurer', 'c2b61330-0821-4c78-a67a-452c01bd0c23',
   '84f33004-e145-4ea7-8c73-c68e2a1048c2', 'Mike Frerichs', '84f33004-e145-4ea7-8c73-c68e2a1048c2', 'Mike Frerichs', '0c0e79e5-ba8d-4d4a-9cf7-fecbec1ecf6e'),
  ('ks', '20182ca9-eb4c-4aa0-8494-0f613710c88b', 'Treasurer', 'de5124c7-ed86-4291-8fe6-aed476bb2295',
   '6dada0fd-8e21-4899-819d-26ba69a75b37', 'Steven Johnson', '6dada0fd-8e21-4899-819d-26ba69a75b37', 'Steven Johnson', 'e17027d7-e1f7-4063-99ac-a4893b3d1241'),
  ('oh', '9c2a4c5e-1262-4138-9446-a0c4736e3780', 'Governor', 'd7199e8a-9094-4445-ad87-41c65af22e9f',
   '9739fb00-209f-4ed0-ad06-b9d97d74ced1', 'Mike DeWine', 'f30a607f-e510-4e51-8be4-ff239d733667', 'Amy Acton', 'cc3bdba3-b9ab-4e41-be68-2da5f7cdaeba'),
  ('oh', 'fe1848f7-956f-4a98-9f48-b19c913dc84a', 'Secretary of State', 'a5a26d40-21a4-4835-822e-f5fc3eeda29f',
   '79276956-dfa1-4bca-9820-ab7c78dd57c8', 'Frank LaRose', 'e17fcba8-1237-4210-8e65-859ed52d38bb', 'Allison Russo', 'caa7db90-69dd-4018-b0f3-f6de013d77db'),
  ('ok', '49173ad9-112e-47ef-8c96-8574fef6d151', 'Attorney General', '9733a77d-0023-4e2e-9389-93fa0270f79a',
   '45dc1b5e-3ba7-4262-a05c-50d36747fcb9', 'Gentner Drummond', '73c17329-d183-413d-935e-d85073319c78', 'Jon Echols', 'ee17728f-f952-42a0-a34a-1585cadd0538'),
  ('ok', '77325b9e-d4ad-42f0-a6e9-70606ac0feb6', 'Corporation Commissioner', 'c4f33e00-7249-41e1-9045-9b319b6c20a6',
   '5fb9e473-e861-449c-b0fa-8dca27957cb4', 'Todd Hiett', '575e5ae0-04b2-496c-b25d-27092e6e0b99', 'Brad Boles', '5132ce0a-0081-469c-8c96-34ba9f40a30d'),
  ('ok', '78dacf12-acf1-41ba-9ccf-637b88d97bcb', 'Governor', 'c8efc98d-cc0e-45fc-83ab-428774590642',
   '7044cbb7-0669-4ecc-80a5-058a52472e4b', 'Kevin Stitt', '8d504ea6-b3cc-4622-8136-fc5029b04b76', 'Mike Mazzei', '45a18331-175f-49dc-8c77-60ea6202a798'),
  ('ok', 'd188cd52-a64c-4378-bc6c-abb89ef38806', 'Lieutenant Governor', 'a83bc55f-4000-4ceb-b70c-0f3ac0ee697f',
   '6fc3e9ea-c13b-4222-ab06-5fd62f8cea4d', 'Matt Pinnell', 'a36d5480-1b1d-4585-93c0-10019064dbc3', 'T. W. Shannon', 'ffc6ba76-b8a3-4029-a4fd-6f5fb30e82c8'),
  ('ok', '2145be7d-ebf2-468a-b950-4aae7d6677d1', 'Treasurer', '90c825b5-6592-469a-b3a8-a7d34671e747',
   'e6f8e7fa-04fd-432a-8985-b8fc5ab908fc', 'Todd Russ', '7f6ef527-09c0-4fa6-b232-25324bed6322', 'Cindy Byrd', '9cf89689-3ddc-4edf-b34c-679aee72cc74'),
  ('ga', '525e4d1f-2648-4101-8ed7-ae4357ca9082', 'Attorney General', '2d9ec24d-73c6-462a-99f3-73ca47099a67',
   'd90f754e-c3c6-44f9-890d-a8f2a9a00d22', 'Chris Carr', '1d40e77c-40f0-4475-bf2f-ff0a544a8eaf', 'Tanya F. Miller', '464ab8bc-f418-4e15-a680-b4eaff2b5471'),
  ('ga', '16c70300-3b6d-461d-995b-e428e2341382', 'Commissioner of Agriculture', 'cf395639-d0ea-4c7d-b13a-aeea540c94e5',
   '3ce6826c-234b-4335-958a-f6c44232c487', 'Tyler Harper', 'a6d43bcd-87d8-4612-aa80-50e86054347c', 'Katherine Juhan-Arnold', 'ecaaea4d-a2e8-4632-9800-9edf37d58db4'),
  ('ga', 'cdeb1136-6c10-451f-9047-49afc8d78837', 'Commissioner of Labor', '19273042-3a3a-49d1-8ebb-092f7ccf70e6',
   'd55e2871-d919-4541-860b-d68fb7af1101', 'Bárbara Rivera Holmes', '11b9a76e-e35b-4855-9acd-ef962d77024f', 'Nikki Porcher', '92128039-8837-4c5b-a99f-3f0672ccd530'),
  ('ga', '2411d0c8-5959-4013-8a32-0cc5ffb9868a', 'Governor', 'a4848351-e84f-4915-b981-cddf94a738e5',
   'd76a1a8b-5316-4e84-b64b-e66843c4763b', 'Brian Kemp', 'dbcec582-574e-4aa4-a518-6fad572ae12c', 'Keisha Bottoms', '6956eda0-44d8-4e4b-b572-b7b37be27fce'),
  ('ga', '57a43f03-22e8-4e06-837e-f048cf982993', 'Insurance and Safety Fire Commissioner', '57cb9ef4-4c0f-4d8c-8e8a-13c80988d31c',
   '3a16e1e7-653b-42bb-8ba3-95138db2c56e', 'John King', '698a8687-8ba2-4a0e-bb2b-3ab589bf5ccc', 'Keisha Sean Waites', '253f60f2-adcd-4bf4-b25d-57b609169a1f'),
  ('ga', '56f2ebbe-b7e1-4790-b50a-ee33707e2a15', 'Lieutenant Governor', '81925421-23f1-4dfc-9cfd-c3a419504a5c',
   '14acb49e-85a6-4367-87fa-0a087d085912', 'Burt Jones', 'ce3bc454-d297-44f7-b145-601cb592d9c2', 'Josh McLaurin', '232b71cb-6bb6-4889-8ad1-55c5326d080f'),
  ('ga', '069e295f-4266-407b-be0c-b31238d0e80b', 'Secretary of State', '8fc72fd0-292d-423a-a8cd-4b079a87b7a8',
   'b5c0a945-8e4f-4617-895d-a75be0e3b48c', 'Brad Raffensperger', '0a762179-d02c-454b-b840-63c1b0d7f6a3', 'Penny Brown Reynolds', '55ac0034-3d6f-468d-a8bd-4ffba3264d7f'),
  ('ga', '502b9268-cc57-4cde-8f00-cfdb467abf89', 'State Superintendent of Schools', 'e8af104e-cc3b-48b6-b9a8-73afdd9da130',
   '5a5315a2-6325-41d3-9f55-94da6e587b14', 'Richard Woods', '8da501e8-d79f-4991-9c74-5e82fa49aef4', 'Lydia Powell', '0b6b44d9-ba19-4e1a-8792-3a843478efca'),
  ('iaG', '26e6c494-f075-478c-8576-3c217e1b2202', 'Governor', '400f947e-7599-4b2a-9aed-373dd3f77aa4',
   '108874f4-314b-44fc-83df-31eea167064b', 'Kim Reynolds', '1446d8e1-e0f8-48b9-87d7-254c13aeafd3', 'Rob Sand', 'ca185236-fb98-4982-85f2-149991d229ae'),
  ('sc', 'ba71d6b9-f182-43ad-8188-d8566266f2d4', 'Attorney General', '7faa6069-7d3d-4d3f-9b92-4ff691d4c86c',
   '36120b17-6913-4ac0-bbc2-deaba73e8cf7', 'Alan Wilson', '0e5143bb-bb29-4139-a869-5777e9760a6c', 'David Stumbo', '22c19160-484c-4c9b-856d-c9d8a26d7335'),
  ('sc', '8b0de7c5-8fa0-46e9-814d-c720f0429975', 'Governor', '0e71933b-b093-4d52-9c06-d67027304218',
   '3043a446-7107-4532-bd90-9f1a5a2f58a1', 'Henry McMaster', '36120b17-6913-4ac0-bbc2-deaba73e8cf7', 'Alan Wilson', '59a02ef7-52c0-4c4c-aed9-3d19b3f1ef85'),
  ('sc', '1ce91b70-b22f-4df1-8877-b665d59ce330', 'Secretary of State', 'd10bba6d-9a43-4345-b3fe-2a57f618b2c4',
   '559e7f33-2285-4cc8-bf8b-4cb88839157e', 'Mark Hammond', '559e7f33-2285-4cc8-bf8b-4cb88839157e', 'Mark Hammond', '7621ca3f-797e-455d-9a61-e0b5dd70e8fd'),
  ('sc', '9a7d767b-3d5f-4cba-86f2-f4092f4fcba5', 'Superintendent of Education', '5cb6455d-967b-46ec-b971-5745c7d44dfe',
   '1885c28c-35e2-4fc9-bf4c-202af6887dbd', 'Ellen Weaver', '1885c28c-35e2-4fc9-bf4c-202af6887dbd', 'Ellen Weaver', '4891742d-0c2e-497b-8b5e-e02e5d689257'),
  ('sc', '8a6811c6-3253-4ae7-993a-13e19b5f1cb9', 'Treasurer', 'f80030d2-b1a4-45cc-9c07-b8a404edfc55',
   '0a0736c2-3e12-4296-9abe-d2b7a793c8b8', 'Curtis Loftis', '0a0736c2-3e12-4296-9abe-d2b7a793c8b8', 'Curtis Loftis', '6fa8edc1-e0b8-43e9-9f22-0ee6a6d39fcb'),
  ('tn', 'b4667b62-fd9f-4ff5-9e5c-068f85ba6ce2', 'Governor', '55b6e07d-2c8d-414e-82f0-dfc1417d08f5',
   'f5b283b7-8415-47cd-9bbe-e909760a67a3', 'Bill Lee', '808ab926-365f-4b8a-a42e-628f11ecc48e', 'Marsha Blackburn', '6e696ce1-db1c-4bbb-a92f-769952fb9871'),
  ('pa', '99415af3-4691-49e5-a00e-33adcbe636d0', 'Governor', '676c861a-8914-4a0f-b145-521f568f3e21',
   'c3956e15-01f6-46cf-95bd-edd43f0ae8f3', 'Josh Shapiro', 'c3956e15-01f6-46cf-95bd-edd43f0ae8f3', 'Josh Shapiro', '048b797c-e0e3-4d70-9b05-925fb0247033'),
  ('pa', '1d40031c-6521-40b7-bd44-1af0da2951b2', 'Lieutenant Governor', '6dd0ed38-bd8a-4d28-8649-74ed90e6c3cf',
   'fc75d0fc-a205-43e2-ab13-80a1caecdff5', 'Austin Davis', 'fc75d0fc-a205-43e2-ab13-80a1caecdff5', 'Austin Davis', '3cd7026c-98dc-44ee-83ab-b22de469f83e');

CREATE TEMP TABLE cc0635_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.office_swearing_in) AS dates,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT old_term_id FROM cc0635_plan)) AS other_terms_md5;

DO $p$
DECLARE bad text;
BEGIN
  -- P1 — early enough that the seats change on the calendar.
  IF CURRENT_DATE >= DATE '2027-01-11' THEN
    RAISE EXCEPTION 'CC_0635 P1: today is %. This file had to run before 2027-01-11; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is unflagged, held today by the pinned person under the pinned open term, with no other term scheduled.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.holder, '; ') INTO bad FROM cc0635_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.office_id = o.id AND t.politician_id = s.holder_id AND t.term_end IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.holder
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.holder_id
      WHERE o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant)
      OR EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0635 P2: not in the state this file records: %', bad; END IF;

  -- P3 — the winner is still the recorded winner of the pinned race, under the pinned name.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.winner, '; ') INTO bad FROM cc0635_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id
       JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
       JOIN essentials.offices ro ON ro.id = r.office_id
       JOIN essentials.offices o ON o.id = s.office_id AND o.district_id = ro.district_id AND o.title = ro.title
       JOIN essentials.politicians p ON p.id = rc.politician_id AND p.full_name = s.winner
      WHERE rc.race_id = s.race_id AND rc.politician_id = s.winner_id AND rc.result = 'won'
        AND (o.id = ro.id OR (r.seats > 1 AND s.holder_id = s.winner_id)));
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0635 P3: not the recorded winner: %', bad; END IF;

  -- P4 — each date falls on the weekday its law names.
  SELECT string_agg(k || ' ' || term_start, '; ') INTO bad FROM cc0635_rule WHERE extract(isodow FROM term_start) <> isodow;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0635 P4: wrong weekday: %', bad; END IF;
END
$p$;

INSERT INTO essentials.office_swearing_in (office_id, election_date, swearing_in_date, basis, authority, source, notes)
SELECT s.office_id, DATE '2026-11-03', r.term_start, r.basis, r.authority, r.src || ' (read 2026-12-29)', 'CC_0635'
  FROM cc0635_plan s JOIN cc0635_rule r USING (k);

SELECT s.k, s.title, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.winner_id, p_term_start => r.term_start,
         p_source => 'Elected 2026-11-03 (recorded as called). Term start: ' || r.authority || ' — ' || r.src || ', read 2026-12-29. CC_0635',
         p_how_started => 'elected', p_how_ended_prev => 'term_expired', p_allow_reelection => (s.holder_id = s.winner_id))
  FROM cc0635_plan s JOIN cc0635_rule r USING (k);

DO $v$
DECLARE n bigint; m text; b record; bad text;
BEGIN
  SELECT * INTO b FROM cc0635_before;

  -- V1 — through the views a voter's page uses: each winner is next from their date, or already current where the date has passed.
  SELECT string_agg(s.k || ' ' || s.title, '; ') INTO bad FROM cc0635_plan s JOIN cc0635_rule r USING (k)
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.winner_id AND p.is_active)
      OR CASE WHEN r.term_start > CURRENT_DATE
           THEN NOT EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id AND nx.politician_id = s.winner_id AND nx.term_start = r.term_start)
           ELSE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder h JOIN essentials.office_terms t ON t.office_id = h.office_id AND t.politician_id = h.politician_id AND t.term_start = r.term_start
                             WHERE h.office_id = s.office_id AND h.politician_id = s.winner_id) END;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0635 V1: winner not shown or archived: %', bad; END IF;

  -- V2 — each old term ends the day before.
  SELECT count(*) INTO n FROM cc0635_plan s JOIN cc0635_rule r USING (k) JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.term_end = r.term_start - 1;
  IF n <> 30 THEN RAISE EXCEPTION 'CC_0635 V2: % of 30 old terms close the day before', n; END IF;

  -- V3 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0635 V3: the current-holder map changed; this file must move nobody today'; END IF;

  -- V4 — +30 terms, +30 dates, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 30 THEN RAISE EXCEPTION 'CC_0635 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in;
  IF n <> b.dates + 30 THEN RAISE EXCEPTION 'CC_0635 V4: office_swearing_in went % -> %', b.dates, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT old_term_id FROM cc0635_plan) AND t.source NOT LIKE '%. CC_0635' OR t.source IS NULL AND t.id NOT IN (SELECT old_term_id FROM cc0635_plan);
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0635 V4: a term outside these 30 seats changed'; END IF;

  RAISE NOTICE 'CC_0635 OK: 30 terms written (0 already begun, same person); nobody moved today';
END
$v$;

COMMIT;
