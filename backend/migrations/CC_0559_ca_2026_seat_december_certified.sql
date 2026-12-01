-- CC_0559 — seat the 82 December 2026 chairs that Los Angeles's certified count settles.
--
--     45  single-seat offices (trustee areas and divisions): one office, one winner
--     21  at-large chairs where the sitting member was re-elected and keeps their own
--      9  at-large chairs where one newcomer takes the one free chair left
--      7  at-large chairs where two or more newcomers arrive and the pairing is a RULE
--     --
--     82  across 58 races and 13 at-large boards
--
--     15 begin 2026-12-04 · 65 begin 2026-12-11 · 2 begin 2026-12-14
--
-- Depends on CC_0558, which records the certified results this file selects on. Applied before
-- it, the derivation below finds nothing and P1 refuses.
--
-- Overwrites nothing. Every row is an INSERT of a new `office_terms` row plus, where a
-- predecessor exists, a `term_end` written onto their open-ended term by `seat_officeholder`.
-- No UPDATE of any value this file did not first record. No row is deleted.
--
-- @incumbency-decision: no-effect — every term boundary written here lands on 2026-12-03/04,
-- 2026-12-10/11 or 2026-12-13/14, all AFTER the 2026-11-03 election, so no incumbency flag
-- computed against that election moves. Same disposition and same check as CC_0456.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHICH CHAIR EACH WINNER TAKES — THREE RULES, AND ONLY TWO OF THEM ARE FACTS
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- A single-seat office needs no rule and is DERIVED below, not pinned: one office, one seat, one
-- certified winner leaves nothing to choose.
--
-- An at-large board does. It carries its race on ONE office row while electing two to four
-- members, and for 11 of these 13 boards our own data holds no dated term that says which chairs
-- are up. 🔴 "SEAT THE OLDEST `term_start`" IS THE RULE EL MONTE BROKE (`CC_0437`) — the date
-- does not discriminate, the source does.
--
-- The source is LA County RR/CC's *List of Offices to be Filled*, General Election November 3
-- 2026, which prints beside each district the number of seats up AND THE SITTING MEMBER OF EACH
-- ONE. Read by coordinate (`data/wave3-december-calls-2026/read-seats-up.mjs`, 44 of 44 chairs
-- matched against our rosters); the method, the controls and the one disagreement it turned up
-- are in that directory's NOTES.md. Given those chairs:
--
--   1. A re-elected sitting member KEEPS THE CHAIR THEY ALREADY HOLD. A convention with a
--      reason, not a source: the alternative invents a seat change that did not happen and cuts
--      a continuing member's tenure in two.                                  (21 rows, `at-large-keeps`)
--   2. Where exactly ONE newcomer arrives, they take the one free chair left. Forced by
--      elimination once rule 1 has run — and safe ONLY because the booklet has already named
--      which chairs are up. Elimination is a count, not a source.            (9 rows, `at-large-new`)
--   3. Where TWO OR MORE newcomers arrive into two or more free chairs, they are paired by the
--      arriving person's name ascending against the free office id ascending.
--                                                                     (7 rows, `at-large-new-paired`)
--
-- 🔴🔴 ON THE SEVEN `at-large-new-paired` ROWS THE SET IS EVIDENCED AND THE PAIRING IS NOT.
--    Three boards: La Puente Valley County Water (2 newcomers into 2 chairs), Palos Verdes
--    Peninsula Unified (3 into 3) and Lennox (2 into 2). NOTHING decides which newcomer takes
--    which chair, and nothing can — the seats are at large and carry no public identity.
--    ▶ That is measured, not assumed: of the 338 officeholder rows in the county's booklet, 221
--    carry a seat identity (`Trustee Area N` 167 plus 8 lettered, `Division N` 43, `Seat N` 3)
--    and 117 carry none. The county prints an identity wherever a seat has one, and prints none
--    on every row of these three boards. DO NOT READ EITHER ROW OF SUCH A PAIR AS SOURCED.
--    It changes nothing a voter sees: both are "Board Member" or "Director", at large, from the
--    same date.
--
-- ⚠ LENNOX'S THIRD CHAIR HAS NO DEPARTING MEMBER. Julio C. Vargas resigned on 2026-08-30, so
--   `ba0547da…` carries `is_vacant` and no open term. It is still a chair this election fills —
--   the booklet says "3 Full Terms" and his own term began 2022-12-01, so it was up at full term
--   and there is no short term hiding in it. P4 expects that chair to be empty and the other 36
--   to still hold the member named beside them.
--
-- ⚠ BALDWIN PARK SEATS A FORMER MEMBER INTO A DIFFERENT CHAIR. Christina Lucero held `0c40cf49…`
--   from 2007 until 2024 and now returns to `6b7cb763…`, John B. de Leon's chair, under rule 2.
--   She is a newcomer to the board as it stands today, which is what the rule turns on.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT THIS FILE DELIBERATELY DOES NOT DO
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴 IT CLEARS NO `is_vacant` FLAG, AND V3 ASSERTS REPO-WIDE THAT NOT ONE MOVED. Seven offices in
--    this plan are flagged vacant — Altadena Library TA 3, Keppel Union TA 3, Lennox,
--    Montebello Unified TA 2, Palmdale TA 1, Palmdale TA 5, Three Valleys MWD Division 3 — and
--    every one of them IS vacant today: the terms this file writes begin on 2026-12-04, 12-11
--    and 12-14, in the future. ▶ OWED, AND DATED: clear those seven on the day each term begins,
--    with the six `CC_0456` already owes on 2026-12-11. `is_vacant` is a cached boolean and
--    cannot flip itself; the terms do. Clearing it early is the `CC_0434` mistake in reverse.
--
-- 🔴 IT SEATS NONE OF THE ELEVEN HELD CONTESTS — five shared with Kern, Ventura, Orange or San
--    Bernardino where we hold only Los Angeles's slice; five whose election was cancelled
--    (CC_0557 and the Norwalk chain); and Lynwood Unified's two-vote margin. P6 refuses if one
--    leaks in.
--
-- 🔴 IT TOUCHES NEITHER OF THE TWO AT-LARGE BOARDS WHOSE RACE-CARRYING OFFICE LOOKS UNSEATED.
--    Mountain View Elementary and Santa Monica-Malibu Unified had every chair seated by
--    `CC_0456`; a multi-seat race hangs off one office row of the body and that row need not be
--    a chair the election fills, which is why they still answer to "nobody is seated into it".
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TEMP TABLE cc0559_seatings (
  office_id      uuid PRIMARY KEY,
  politician_id  uuid NOT NULL,
  seat_date      date NOT NULL,
  kind           text NOT NULL,
  expect_holder  uuid,          -- who production must still show in this chair (at-large only)
  chair_vacant   boolean NOT NULL DEFAULT false,
  allow_reelect  boolean NOT NULL,
  CONSTRAINT cc0559_kind CHECK (kind IN ('single','at-large-keeps','at-large-new','at-large-new-paired'))
) ON COMMIT DROP;

WITH sw AS (
  SELECT * FROM essentials.office_swearing_in
   WHERE basis = 'statute'
     AND swearing_in_date BETWEEN DATE '2026-12-01' AND DATE '2026-12-31'
), unseated AS (
  SELECT sw.* FROM sw
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                      WHERE t.office_id = sw.office_id AND t.term_start = sw.swearing_in_date)
), single AS (
  -- 🔴 DERIVED, NOT PINNED, AND SCOPED BY THE SOURCE CC_0558 WROTE. Selecting on
  --    `result = 'won'` alone would also sweep in winners recorded by another wave against
  --    another document; this file seats only what the certified Statement of Votes Cast
  --    settled. Applied before that file, this CTE is empty and P1 says so.
  SELECT u.office_id, rc.politician_id, u.swearing_in_date AS seat_date, 'single'::text AS kind,
         NULL::uuid AS expect_holder, false AS chair_vacant
    FROM unseated u
    JOIN essentials.races r ON r.office_id = u.office_id AND r.seats = 1
    JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
    JOIN essentials.race_candidates rc ON rc.race_id = r.id AND rc.result = 'won'
     AND rc.result_certainty = 'certified'
     AND rc.result_source LIKE '%2026-11-27%' AND rc.result_source LIKE '%Statement of Votes Cast%'
), at_large(office_id, politician_id, seat_date, kind, expect_holder, chair_vacant) AS (VALUES
  -- Baldwin Park Unified Board
  ('0c40cf49-6d98-4255-9af7-132491047e9f'::uuid, '2b298d7b-51e0-4825-a6a4-dba66f69d184'::uuid, DATE '2026-12-11', 'at-large-keeps', '2b298d7b-51e0-4825-a6a4-dba66f69d184'::uuid, false),  -- NORMA OLMOS ← Norma Olmos
  ('6b7cb763-e449-4d4c-84b6-1ebc24e0d402'::uuid, '9415a392-c980-4e48-9082-a393e3277c2a'::uuid, DATE '2026-12-11', 'at-large-new', '3f02aa66-cbd1-4c67-a8a4-be3f7bc8c516'::uuid, false),  -- CHRISTINA LUCERO ← John B. de Leon
  -- Bassett Unified Board
  ('1c6b7e1c-1aef-46ac-b158-4fa9293e8251'::uuid, '3adb0362-a0f2-4d41-8ed6-4e8cc02f45d0'::uuid, DATE '2026-12-11', 'at-large-new', '35216523-9507-404e-a967-b6643a423917'::uuid, false),  -- S BROWN-VAZQUEZ ← Dolores Rivera
  ('53fb87f3-fca5-47c6-8a5c-1f6bead353f0'::uuid, '3a2d72cd-8ad7-4080-96ea-e5b2296e3f12'::uuid, DATE '2026-12-11', 'at-large-keeps', '3a2d72cd-8ad7-4080-96ea-e5b2296e3f12'::uuid, false),  -- AARON SIMENTAL ← Aaron Simental
  ('5d779697-2865-4047-a919-acee7f27c180'::uuid, '16a82de0-755d-4e2e-87fa-1d1f86cdfdb2'::uuid, DATE '2026-12-11', 'at-large-keeps', '16a82de0-755d-4e2e-87fa-1d1f86cdfdb2'::uuid, false),  -- PATRICE STANZIONE ← Patrice Stanzione
  -- Beverly Hills Unified Board
  ('527e2f3c-2e4c-452e-a925-ab05c624ba18'::uuid, '73881ac1-ff3a-4dbc-a489-723b790601d0'::uuid, DATE '2026-12-11', 'at-large-keeps', '73881ac1-ff3a-4dbc-a489-723b790601d0'::uuid, false),  -- JUDITH MANOUCHEHRI ← Judith Manouchehri
  ('7406e574-089c-4af3-aa03-b2a65b9c77d3'::uuid, 'e7bafee9-7ca8-484f-be51-6c93eb04c3da'::uuid, DATE '2026-12-11', 'at-large-new', 'a1e9b61d-96e0-47be-ae4f-dab05158e56b'::uuid, false),  -- DAVID CIENFUEGOS ← Rachelle Marcus
  -- La Canada Unified Board
  ('06396e01-acee-4074-99c9-ff684e4d8f54'::uuid, '9c2984dd-aed7-4447-ac6e-91d3341a2835'::uuid, DATE '2026-12-11', 'at-large-keeps', '9c2984dd-aed7-4447-ac6e-91d3341a2835'::uuid, false),  -- DAN JEFFRIES ← Dan Jeffries
  ('49d8f36e-efa1-402f-be5d-229d5d9d72e3'::uuid, '6d0b584a-7deb-462b-b6e6-cf02c06d338b'::uuid, DATE '2026-12-11', 'at-large-new', '42a6fdbb-efdd-4980-92f7-d878dd5d5cbf'::uuid, false),  -- SUSAN MOORE ← Joe Radabaugh
  ('4b494c87-ee4c-4dde-923c-304142c46bf6'::uuid, '2603c095-a19c-43d4-9be6-9925db6055cb'::uuid, DATE '2026-12-11', 'at-large-keeps', '2603c095-a19c-43d4-9be6-9925db6055cb'::uuid, false),  -- OCTAVIA THUSS ← Octavia Thuss
  -- La Puente Valley County Water District
  ('2ee0fe8c-eda9-565d-b701-6cb82e9d58cd'::uuid, 'f36bc12d-0c80-4e25-a68f-ac39975ae8d8'::uuid, DATE '2026-12-04', 'at-large-new-paired', 'cc0e68aa-78fe-5193-88fb-ddb38be62777'::uuid, false),  -- CHARLIE J CHAVEZ ← Henry P. Hernandez
  ('51a2d7a8-bd86-54e4-8ec6-190d081d7825'::uuid, 'b3026354-7889-458d-920b-541bc21753fa'::uuid, DATE '2026-12-04', 'at-large-new-paired', '22ea3a62-c0dc-59cf-b532-729222cd5bcd'::uuid, false),  -- GEORGENE NAVARRETE ← John P. Escalera
  ('cb80e8ac-88b7-5a9c-9d5e-53218aef06ce'::uuid, '6e738bc6-1f71-545e-8165-382c62744fbd'::uuid, DATE '2026-12-04', 'at-large-keeps', '6e738bc6-1f71-545e-8165-382c62744fbd'::uuid, false),  -- CESAR J BARAJAS ← Cesar J. Barajas
  -- Lennox Board
  ('04f8783a-3549-4b04-a486-63c77d5c1b13'::uuid, '1baf211d-d0c6-5447-9abf-fb97442a2e73'::uuid, DATE '2026-12-11', 'at-large-keeps', '1baf211d-d0c6-5447-9abf-fb97442a2e73'::uuid, false),  -- MARIA D GONZALEZ ← Angeles Gonzalez
  ('1802d82f-6370-4072-a61b-914a19bf35e8'::uuid, '70814856-4008-4a95-bb4c-73df4fb17e2c'::uuid, DATE '2026-12-11', 'at-large-new-paired', 'ac5d3733-1925-5de1-a2b5-3385385185ff'::uuid, false),  -- JOSE LUIS BECERRA ← Karina Cordero
  ('ba0547da-8034-4e08-a0eb-63ee861e7457'::uuid, 'fd4f1125-65f1-44cb-82bf-34b00c86e776'::uuid, DATE '2026-12-11', 'at-large-new-paired', '9c217f95-ba7f-5f01-84c8-289c8b16281d'::uuid, true),  -- JAIME VACA ← Julio C. Vargas (chair vacant)
  -- Palos Verdes Library District
  ('78d592e2-750c-5f5b-aa13-94434ec6f669'::uuid, '686e6290-331b-5f64-8cee-271847bcc909'::uuid, DATE '2026-12-04', 'at-large-keeps', '686e6290-331b-5f64-8cee-271847bcc909'::uuid, false),  -- JONATHAN BEUTLER ← Jonathan Beutler
  ('8e0b0e80-f682-5f36-b204-f9540a8b6bd2'::uuid, '13e52de7-720b-5f3a-b3cf-b6e7b61af755'::uuid, DATE '2026-12-04', 'at-large-keeps', '13e52de7-720b-5f3a-b3cf-b6e7b61af755'::uuid, false),  -- BETH K WHITTENBURY ← Beth Whittenbury
  ('edc68eb6-3488-54eb-aeef-1012a669c1fb'::uuid, 'ff19481d-777d-457d-a0eb-943ec46482ac'::uuid, DATE '2026-12-04', 'at-large-new', 'ce18d3ef-ad16-571a-abc3-7eda8b20c8db'::uuid, false),  -- M D VILLA LATHROP ← Rosa Kwon Easton
  -- Palos Verdes Peninsula Unified Board
  ('34b5dfaf-1f7c-4300-9207-db8f59038292'::uuid, '71010c96-dcaa-469f-bd2a-0dcb4efbdd2e'::uuid, DATE '2026-12-11', 'at-large-new-paired', '7369ca2d-8aa8-40af-ace0-99a039b6e940'::uuid, false),  -- ALLYSON LEHRER ← Sara Deen
  ('35a185bd-ef00-4618-96e2-773c8a852a62'::uuid, '4e11bc11-b0c2-4fb6-a25c-214e6fc8f667'::uuid, DATE '2026-12-11', 'at-large-new-paired', '36396884-07c8-46d0-a6dd-cb7336010591'::uuid, false),  -- JEREMY VANDERHAL ← Linda Kurt
  ('7a6f043b-46b2-4a27-bca8-3954de3dcd23'::uuid, '90dcc269-8d36-47d1-9c92-61ed179e8582'::uuid, DATE '2026-12-11', 'at-large-new-paired', '5f0a5523-6f18-49e0-93ff-6e27abe5024d'::uuid, false),  -- LOUIS M HARLEY ← Linda Reid
  -- San Gabriel Unified Board
  ('a8cc42d0-37b6-4737-98f7-e2861176c368'::uuid, '15e67783-c78d-4269-b164-f7355f009d50'::uuid, DATE '2026-12-11', 'at-large-keeps', '15e67783-c78d-4269-b164-f7355f009d50'::uuid, false),  -- GINA L CHI ← Gina Chi
  ('a9902dc7-8026-47d8-b297-f243431677e0'::uuid, '803ee656-879e-438e-8ff6-072830ba2c86'::uuid, DATE '2026-12-11', 'at-large-keeps', '803ee656-879e-438e-8ff6-072830ba2c86'::uuid, false),  -- R O HAAS ← Rochelle Kate Haas
  ('bef43616-51b2-4fe8-8dea-d713f5f2df68'::uuid, '712f9f03-7986-4b33-a065-2899ff8745b5'::uuid, DATE '2026-12-11', 'at-large-new', '7b04dc2f-b4c0-420b-9146-e9d36acabc51'::uuid, false),  -- CECILIA R KEFFER ← Gary Thomas Scott
  -- Valle Lindo Elementary Board
  ('51857320-ec95-485e-990e-9892ce099723'::uuid, 'bf08d8ff-da23-4608-a774-027d310eefd9'::uuid, DATE '2026-12-11', 'at-large-new', 'f3eb5137-822f-5007-b242-5dd383bc485e'::uuid, false),  -- ANGELICA GARCIA ← Veronica Lauria
  ('572a42ad-7320-4c5d-902c-b9d2e8694e2a'::uuid, '58c035bb-582e-529c-a73a-ee4ae2d74532'::uuid, DATE '2026-12-11', 'at-large-keeps', '58c035bb-582e-529c-a73a-ee4ae2d74532'::uuid, false),  -- JACQUELINE J RUBIO ← Jacqueline Rubio
  ('d0bbd636-7ab3-486a-be75-30299ca20319'::uuid, '40f14ef7-a963-5f9d-8724-c2e1369437fc'::uuid, DATE '2026-12-11', 'at-large-keeps', '40f14ef7-a963-5f9d-8724-c2e1369437fc'::uuid, false),  -- RUDY T MARTINEZ ← Rudy Martinez
  -- Valley County Water District
  ('85d6eb45-70bc-5f55-a5a6-610c9ac31d52'::uuid, '7c11d4bf-72b7-464f-879c-6c6a589fa933'::uuid, DATE '2026-12-04', 'at-large-new', 'a035c666-48cc-5c1c-8855-8d50cbd3328d'::uuid, false),  -- ERIK PENA ← Lenet Pacheco
  ('9307fb86-a1f3-56ba-a114-a750437335ec'::uuid, '62b019e0-eac0-5cce-8ec2-002e596b9b1b'::uuid, DATE '2026-12-04', 'at-large-keeps', '62b019e0-eac0-5cce-8ec2-002e596b9b1b'::uuid, false),  -- DAVID L MUSE ← David L. Muse
  ('fd709065-c549-5c4b-93db-017ed09f90ff'::uuid, 'f4550d05-abc9-5ac7-86b0-f6ccce289787'::uuid, DATE '2026-12-04', 'at-large-keeps', 'f4550d05-abc9-5ac7-86b0-f6ccce289787'::uuid, false),  -- JAZMIN LEOS ← Jazmin Leos
  -- Westside Union Elementary Board
  ('00d4c7a1-bc0a-4277-bb7a-e4049466100c'::uuid, '9ee35644-a523-59a0-bc3a-2551d7423e3b'::uuid, DATE '2026-12-11', 'at-large-keeps', '9ee35644-a523-59a0-bc3a-2551d7423e3b'::uuid, false),  -- ANDREW ROWE ← Andrew Rowe
  ('04a7b55a-c3ef-4c88-ae34-ffc7d9e0a465'::uuid, 'caf0babc-cc93-5e4d-9358-5259f37f0f7a'::uuid, DATE '2026-12-11', 'at-large-keeps', 'caf0babc-cc93-5e4d-9358-5259f37f0f7a'::uuid, false),  -- JOHN CURIEL ← John Curiel
  ('c61efa65-95cf-4b35-a6bb-2e7f4d4cef41'::uuid, '33423034-becb-58d2-b1e2-78eb79d6038f'::uuid, DATE '2026-12-11', 'at-large-keeps', '33423034-becb-58d2-b1e2-78eb79d6038f'::uuid, false),  -- JENNIFER NAVARRO ← Jennifer Navarro
  -- Wiseburn Unified Board
  ('0ad519b3-d3cd-456a-91a9-72cf80aa70a0'::uuid, '222398b8-6bb0-489a-97c2-e39e6f01cc51'::uuid, DATE '2026-12-11', 'at-large-keeps', '222398b8-6bb0-489a-97c2-e39e6f01cc51'::uuid, false),  -- ROGELIO BANUELOS ← Roger Bañuelos
  ('3c013e26-641d-403c-bd24-2dc3b69ad020'::uuid, '8176da78-9463-4b4e-bb51-7dddd52f08ec'::uuid, DATE '2026-12-11', 'at-large-new', 'df12544d-85da-49e1-b780-491fa9a8d30e'::uuid, false),  -- DAWSON BRUCKMAN ← Rebecca Hamburg-Cappy
  ('405e8520-7f2c-4a64-8ffe-10363d8ecef1'::uuid, 'f0d1e10d-4b28-41b6-b511-a4df7091ada2'::uuid, DATE '2026-12-11', 'at-large-keeps', 'f0d1e10d-4b28-41b6-b511-a4df7091ada2'::uuid, false)   -- NELSON E MARTINEZ ← Nelson Martinez
)
INSERT INTO cc0559_seatings (office_id, politician_id, seat_date, kind, expect_holder, chair_vacant, allow_reelect)
SELECT x.office_id, x.politician_id, x.seat_date, x.kind, x.expect_holder, x.chair_vacant,
       -- 🔴 PER ROW, NOT TRUE EVERYWHERE. `seat_officeholder` refuses by default when the person
       -- already holds the seat, and that refusal is the guard on every chair that CHANGES
       -- HANDS. Setting it true globally would disarm it on all 82.
       (och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect
  FROM (SELECT * FROM single UNION ALL SELECT * FROM at_large) x
  LEFT JOIN essentials.office_current_holder och ON och.office_id = x.office_id;

-- ─── Pre-flight ────────────────────────────────────────────────────────────────────────────

DO $cc0559$
DECLARE
  n int; m int; d text; bad text;
BEGIN
  -- P1 — the selection. Count, kind breakdown and digest, captured 2026-11-30 against
  -- production. A derivation that drifts — a result newly recorded, a chair taken by another
  -- session, CC_0558 not yet applied — changes this and the file refuses rather than seating a
  -- set nobody reviewed.
  SELECT count(*) INTO n FROM cc0559_seatings;
  IF n <> 82 THEN
    RAISE EXCEPTION 'CC_0559 P1: selection is % rows, expected 82 (is CC_0558 applied?)', n;
  END IF;
  SELECT count(*) FILTER (WHERE kind = 'single'), count(*) FILTER (WHERE kind <> 'single')
    INTO n, m FROM cc0559_seatings;
  IF n <> 45 OR m <> 37 THEN
    RAISE EXCEPTION 'CC_0559 P1: % single and % at-large, expected 45 and 37', n, m;
  END IF;
  SELECT md5(string_agg(office_id::text||'|'||politician_id::text||'|'||seat_date::text, E'\n'
                        ORDER BY office_id::text||'|'||politician_id::text||'|'||seat_date::text))
    INTO d FROM cc0559_seatings;
  IF d <> 'eb23c0d574e7ae0128ee0c63c593fb0f' THEN
    RAISE EXCEPTION 'CC_0559 P1: selection digest is %, expected eb23c0d574e7ae0128ee0c63c593fb0f', d;
  END IF;

  -- P2 — 🔴 NO DATE IS TAKEN ON TRUST. Every seat_date must be the office's OWN statutory
  -- swearing-in date, read from essentials.office_swearing_in. A literal would agree with itself
  -- however wrong it was, and these three dates are close enough to transpose.
  -- 🔴🔴 AND THE DATE IS NOT ON EVERY CHAIR. `office_swearing_in` is recorded for the office a
  -- race hangs off, NOT for every office of an at-large body: 25 of these 37 chairs carry no row
  -- at all. Comparing each chair with its OWN row therefore fails on a perfectly correct date,
  -- and — far worse the other way — a gate written as `sw.swearing_in_date <> s.seat_date` would
  -- PASS every one of those 25 vacuously, because NULL <> date is NULL. ▶ A chair takes the
  -- statutory date recorded for its BODY, and the body must publish exactly one.
  SELECT string_agg(t.label || ' / ' || t.title || ': ' || t.seat_date::text ||
                    ' vs ' || coalesce(t.statutory::text, 'no statutory date for this body'), '; ')
    INTO bad
    FROM (SELECT d2.label, o.title, s.seat_date,
                 (SELECT min(sw.swearing_in_date) FROM essentials.office_swearing_in sw
                    JOIN essentials.offices o3 ON o3.id = sw.office_id
                   WHERE o3.district_id = o.district_id AND sw.basis = 'statute'
                     AND sw.swearing_in_date BETWEEN DATE '2026-12-01' AND DATE '2026-12-31') AS statutory,
                 (SELECT count(DISTINCT sw.swearing_in_date) FROM essentials.office_swearing_in sw
                    JOIN essentials.offices o3 ON o3.id = sw.office_id
                   WHERE o3.district_id = o.district_id AND sw.basis = 'statute'
                     AND sw.swearing_in_date BETWEEN DATE '2026-12-01' AND DATE '2026-12-31') AS dates
            FROM cc0559_seatings s
            JOIN essentials.offices o ON o.id = s.office_id
            JOIN essentials.districts d2 ON d2.id = o.district_id) t
   WHERE t.statutory IS DISTINCT FROM t.seat_date OR t.dates <> 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0559 P2: a seat date is not the statutory date of its body, or the body publishes more than one — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0559_seatings
   WHERE seat_date NOT IN (DATE '2026-12-04', DATE '2026-12-11', DATE '2026-12-14');
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0559 P2: % row(s) sit outside the three December handover dates', n;
  END IF;

  -- P3 — every person seated here won a certified contest FOR THIS BODY. Not "is a winner
  -- somewhere": the race must belong to the same district as the chair. That is the arm that
  -- would catch a winner pasted onto a neighbouring board.
  SELECT string_agg(d2.label || ' / ' || p.full_name, '; ') INTO bad
    FROM cc0559_seatings s
    JOIN essentials.offices o ON o.id = s.office_id
    JOIN essentials.districts d2 ON d2.id = o.district_id
    JOIN essentials.politicians p ON p.id = s.politician_id
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id
       JOIN essentials.offices o2 ON o2.id = r.office_id AND o2.district_id = o.district_id
       JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
      WHERE rc.politician_id = s.politician_id AND rc.result = 'won'
        AND rc.result_certainty = 'certified');
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0559 P3: seated without a certified win on this body — %', bad;
  END IF;

  -- P4 — 🔴🔴 THE PINNED CHAIRS, AGAINST PRODUCTION. The booklet is the only source for which
  -- chair each at-large winner takes, and the way that read fails is a REAL NAME against the
  -- WRONG CHAIR. So every pinned chair must still hold the member named beside it — and the one
  -- chair pinned as empty must still be empty. A board reorganised since 2026-11-30 stops here.
  SELECT string_agg(d2.label || ' / ' || o.title || ': expected ' ||
                    coalesce(pe.full_name, '(vacant)') || ', found ' ||
                    coalesce(pa.full_name, '(vacant)'), '; ') INTO bad
    FROM cc0559_seatings s
    JOIN essentials.offices o ON o.id = s.office_id
    JOIN essentials.districts d2 ON d2.id = o.district_id
    -- ⚠ "THE HOLDER" IS NOT "THE CURRENT HOLDER". Lennox's third chair is one this election
    --   fills and nobody sits in it: Julio C. Vargas resigned on 2026-08-30. Pinning it as
    --   simply empty would match ANY vacant chair on that board, so the pin names him and this
    --   lateral takes the open term where there is one and the most recently ended term where
    --   there is not — the same reading `read-seats-up.mjs` used against the booklet.
    LEFT JOIN LATERAL (
      SELECT t.politician_id
        FROM essentials.office_terms t
       WHERE t.office_id = s.office_id
       ORDER BY (t.term_end IS NULL) DESC, t.term_end DESC NULLS FIRST
       LIMIT 1
    ) och ON true
    LEFT JOIN essentials.politicians pa ON pa.id = och.politician_id
    LEFT JOIN essentials.politicians pe ON pe.id = s.expect_holder
   WHERE s.kind <> 'single'
     AND och.politician_id IS DISTINCT FROM s.expect_holder;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0559 P4: a pinned chair does not hold the member this file names — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0559_seatings s
    JOIN essentials.offices o ON o.id = s.office_id
   WHERE s.chair_vacant <> o.is_vacant AND s.kind <> 'single';
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0559 P4: % at-large chair(s) disagree with production about being vacant', n;
  END IF;

  -- P5 — each at-large board seats exactly as many chairs as its race has seats, and every
  -- certified winner of that race is seated exactly once. A board half-seated leaves a body
  -- with two members claiming one chair and a winner with none.
  SELECT string_agg(t.label || ': ' || t.seated || ' chair(s) for ' || t.seats || ' seat(s)', '; ')
    INTO bad
    FROM (SELECT d2.label, max(r.seats) AS seats, count(*) AS seated
            FROM cc0559_seatings s
            JOIN essentials.offices o ON o.id = s.office_id
            JOIN essentials.districts d2 ON d2.id = o.district_id
            JOIN essentials.offices o2 ON o2.district_id = d2.id
            JOIN essentials.races r ON r.office_id = o2.id AND r.seats > 1
            JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
           WHERE s.kind <> 'single'
           GROUP BY d2.label) t
   WHERE t.seated <> t.seats;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0559 P5: an at-large board is not fully seated — %', bad;
  END IF;

  -- P6 — nothing is seated twice, and none of the eleven held contests is in the selection.
  SELECT count(*) INTO n FROM cc0559_seatings s
   WHERE EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = s.office_id AND t.term_start = s.seat_date);
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0559 P6: % office(s) already carry a term starting on their seat date', n;
  END IF;
  SELECT string_agg(DISTINCT d2.label, '; ') INTO bad
    FROM cc0559_seatings s
    JOIN essentials.offices o ON o.id = s.office_id
    JOIN essentials.districts d2 ON d2.id = o.district_id
   WHERE d2.label IN ('Lynwood Unified Board','Wrightwood Community Services District',
                      'Hawthorne Board','Hermosa Beach City Elementary Board',
                      'Manhattan Beach Unified Board','San Marino Unified Board',
                      'Norwalk-La Mirada Unified School Board - Trustee Area 5',
                      'Antelope Valley Community College Board - Trustee Area 2',
                      'Antelope Valley Joint Union High School Board - Trustee Area 1',
                      'Las Virgenes Unified Board',
                      'Rowland Unified School Board - Trustee Area 5');
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0559 P6: a held contest leaked into the selection — %', bad;
  END IF;

  -- P7 — no person is seated into two chairs by this file. One winner, one chair.
  SELECT count(*) INTO n FROM (SELECT politician_id FROM cc0559_seatings
                                GROUP BY politician_id HAVING count(*) > 1) t;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0559 P7: % person(s) are seated into more than one chair', n;
  END IF;

  RAISE NOTICE 'CC_0559 pre-flight OK — 82 chairs, 45 single and 37 at-large';
END
$cc0559$;

-- ─── Baselines captured IN the transaction, not typed ──────────────────────────────────────
CREATE TEMP TABLE cc0559_before AS
  SELECT (SELECT count(*) FROM essentials.offices WHERE is_vacant) AS vacant_offices,
         (SELECT count(*) FROM essentials.office_terms) AS terms;

-- ─── Write ─────────────────────────────────────────────────────────────────────────────────

DO $cc0559w$
DECLARE
  r record; n int := 0;
BEGIN
  FOR r IN SELECT * FROM cc0559_seatings ORDER BY seat_date, office_id LOOP
    PERFORM essentials.seat_officeholder(
      r.office_id,
      r.politician_id,
      r.seat_date,
      'CC_0559: 2026-11-03 California general, certified by Los Angeles County on 2026-11-27; ' ||
        CASE r.kind
          WHEN 'single'              THEN 'single-seat office, date from essentials.office_swearing_in'
          WHEN 'at-large-keeps'      THEN 'at-large board, member re-elected and keeps the chair they already hold'
          WHEN 'at-large-new'        THEN 'at-large board, the one chair left free once the re-elected members keep theirs'
          ELSE 'at-large board, chair assigned by the declared pairing rule — the set is evidenced, this pairing is not'
        END,
      p_allow_reelection => r.allow_reelect);
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'CC_0559 seated % chair(s)', n;
END
$cc0559w$;

-- ─── Post-verify ───────────────────────────────────────────────────────────────────────────

DO $cc0559v$
DECLARE
  n int; bad text;
BEGIN
  -- V1 — all 82 terms exist, with the right person, on the right day, and open-ended.
  SELECT count(*) INTO n
    FROM cc0559_seatings s
    JOIN essentials.office_terms t ON t.office_id = s.office_id AND t.term_start = s.seat_date
   WHERE t.politician_id = s.politician_id AND t.term_end IS NULL;
  IF n <> 82 THEN
    RAISE EXCEPTION 'CC_0559 V1: % of 82 terms are present as written', n;
  END IF;

  -- V2 — 🔴🔴 THE PREDECESSOR ENDS EXACTLY THE DAY BEFORE, NOT MERELY "DOES NOT OVERLAP".
  -- Asking for no overlap tests nothing here: `office_terms_no_overlap` is an EXCLUDE constraint
  -- that already forbids two overlapping terms on one office, so that gate could never fire and
  -- a control written for it dies on the constraint instead (the CC_0557 finding). A GAP
  -- violates no constraint, and a gap is a chair that reads as empty for days.
  -- ⚠ `term_start IS NULL` is real here (the phase-2 backfill), and `NULL < date` is NULL, not
  --   false — so the predicate must say so explicitly or a correctly closed term drops out.
  -- ⚠ AND IT HAS TWO ARMS, BECAUSE SEVEN OF THESE CHAIRS HAD NOBODY TO CLOSE. Altadena Library
  --   TA 3, Keppel Union TA 3, Montebello Unified TA 2, Palmdale TA 1, Palmdale TA 5 and Three
  --   Valleys MWD Division 3 carry no earlier term at all, and Lennox's ended on 2026-08-30 when
  --   Julio C. Vargas resigned. For those a gap is CORRECT and the day-before rule is the wrong
  --   question; for the other 75 it is the whole question. Both arms assert their own row count,
  --   so neither can quietly cover nothing.
  SELECT string_agg(d2.label || ' / ' || o.title || ': previous term ends ' ||
                    coalesce(prev.ends::text, 'never'), '; ') INTO bad
    FROM cc0559_seatings s
    JOIN essentials.offices o ON o.id = s.office_id
    JOIN essentials.districts d2 ON d2.id = o.district_id
    JOIN LATERAL (
      SELECT max(t.term_end) AS ends FROM essentials.office_terms t
       WHERE t.office_id = s.office_id
         AND (t.term_start IS NULL OR t.term_start < s.seat_date)
    ) prev ON true
   WHERE NOT o.is_vacant AND prev.ends IS DISTINCT FROM s.seat_date - 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0559 V2: a predecessor does not end the day before the new term — %', bad;
  END IF;
  SELECT count(*) INTO n FROM cc0559_seatings s
    JOIN essentials.offices o ON o.id = s.office_id WHERE NOT o.is_vacant;
  IF n <> 75 THEN
    RAISE EXCEPTION 'CC_0559 V2: the day-before rule covered % chairs, expected 75', n;
  END IF;
  -- the seven that were empty must have been EMPTY, not merely unflagged: no term may cover the
  -- day before the new one begins.
  SELECT string_agg(d2.label || ' / ' || o.title, '; ') INTO bad
    FROM cc0559_seatings s
    JOIN essentials.offices o ON o.id = s.office_id
    JOIN essentials.districts d2 ON d2.id = o.district_id
   WHERE o.is_vacant
     AND EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = s.office_id
                    AND (t.term_start IS NULL OR t.term_start <= s.seat_date - 1)
                    AND (t.term_end IS NULL OR t.term_end >= s.seat_date - 1)
                    AND t.term_start IS DISTINCT FROM s.seat_date);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0559 V2: a chair flagged vacant was occupied the day before its new term — %', bad;
  END IF;

  -- V3 — repo-wide, not file-wide: no `is_vacant` flag moved anywhere. `CC_0434` cleared flags
  -- across "every office this migration touched" and fired a new DEAD_GEOGRAPHY bucket in a
  -- master-only gate within minutes. These seven are owed on the day each term begins.
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant;
  IF n <> (SELECT vacant_offices FROM cc0559_before) THEN
    RAISE EXCEPTION 'CC_0559 V3: vacant offices moved from % to %',
      (SELECT vacant_offices FROM cc0559_before), n;
  END IF;
  SELECT count(*) INTO n FROM cc0559_seatings s
    JOIN essentials.offices o ON o.id = s.office_id WHERE o.is_vacant;
  IF n <> 7 THEN
    RAISE EXCEPTION 'CC_0559 V3: % of the seated offices are still flagged vacant, expected 7', n;
  END IF;

  -- V4 — the table grew by exactly the 82 rows this file inserted. A helper that also wrote a
  -- row somewhere else, or a trigger, shows here and in no gate above.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> (SELECT terms FROM cc0559_before) + 82 THEN
    RAISE EXCEPTION 'CC_0559 V4: office_terms grew by %, expected 82',
      n - (SELECT terms FROM cc0559_before);
  END IF;

  -- V5 — every chair this file filled has exactly one term covering its seat date. The EXCLUDE
  -- constraint forbids an overlap; it says nothing about a chair left with none.
  SELECT count(*) INTO n
    FROM cc0559_seatings s
   WHERE (SELECT count(*) FROM essentials.office_terms t
           WHERE t.office_id = s.office_id
             AND (t.term_start IS NULL OR t.term_start <= s.seat_date)
             AND (t.term_end IS NULL OR t.term_end >= s.seat_date)) <> 1;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0559 V5: % chair(s) are not covered by exactly one term on their seat date', n;
  END IF;

  RAISE NOTICE 'CC_0559 OK — 82 chairs seated across 58 races and 13 at-large boards';
END
$cc0559v$;

COMMIT;
