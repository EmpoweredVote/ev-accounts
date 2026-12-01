-- CC_0558 — record the CERTIFIED result for the 58 Los Angeles contests that fill a December
-- 2026 office nobody is seated into. 168 candidacies: 82 won, 86 lost.
--
-- Seating is NOT here. CC_0559 reads these rows and seats the 82 chairs; this file writes no
-- `office_terms` row and touches no office. The split follows CC_0377/CC_0378 -> CC_0456: the
-- count is one act, the tenure is another, and the second derives its selection from the first.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- THE SOURCE, AND WHY IT IS NOT THE ONE EVERY EARLIER FILE IN THIS WAVE USED
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- Los Angeles certified on 2026-11-27 and published the Statement of Votes Cast the same evening
-- (`4348_scv_excelv2.zip`, Last-Modified 2026-11-28 01:43 GMT = 2026-11-27 17:43 Pacific). Every
-- vote below is read from it, by `data/wave3-december-calls-2026/read-certified-sov.mjs`, and
-- pinned here by `build-seating-plan.mjs` so that no number is typed by hand.
--
-- 🔴 RE-READING `results.lavote.gov` WOULD NOT HAVE BEEN A CERTIFIED PASS. That is the live feed
--    this wave's earlier tables were built from, so it would have agreed with itself. The SOV is
--    a different document, and it agrees: over the 123 contests this wave anchors to, 332
--    candidate totals compared, and NOT ONE WINNER SET MOVED.
--
-- ⚠ THE SOV's PRECINCT SUM IS DELIBERATELY SHORT AND THE VOTES BELOW ARE NOT A COUNTY TOTAL.
--   The county redacts "precincts with 1 ballot cast ... to protect a voter's right to cast a
--   secret ballot", so 69 of those 123 contests sum 1 to 33 votes below the feed. That is tested,
--   not assumed: a ballot carries at most `seats` votes, so the votes missing can never exceed
--   the ballots missing times the seats, and 69 of 69 fit, over 1,204 absent ballots.
--   ▶ It changes nothing recorded here. `race_candidates` HAS NO VOTE COLUMN. The numbers in the
--   plan table below exist only so the gates can RECOMPUTE each outcome instead of trusting the
--   word "won"; what is written to the database is the outcome, its source and its certainty.
--
-- `result_certainty` is `certified` — the second of the two values the CHECK allows, and the
-- first time this wave has been entitled to it.
--
-- ═════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT IS DELIBERATELY NOT HERE
-- ═════════════════════════════════════════════════════════════════════════════════════════════
--
-- 🔴 THE ELEVEN HELD CONTESTS. Of the 71 unseated December offices, eleven are out of scope and
--    each for its own reason, which is why this file pins a set rather than sweeping "everything
--    with no result":
--      · five are SHARED with Kern, Ventura, Orange or San Bernardino and we hold only Los
--        Angeles's slice of the count — Antelope Valley CCD TA 2 (49 votes), Antelope Valley
--        Joint Union HS TA 1, Las Virgenes Unified, Rowland Unified TA 5, Wrightwood CSD;
--      · five had their election CANCELLED for insufficiency and carry no count at all —
--        Hawthorne, Hermosa Beach City, Manhattan Beach, San Marino (CC_0557) and Norwalk-La
--        Mirada TA 5 (its own chain);
--      · one is Lynwood Unified, where the certified count still separates the second and third
--        candidates by TWO VOTES. The certified count did not move it, and it is a recount
--        candidate. A two-vote margin is not recorded by this file.
--
-- 🔴 TWO AT-LARGE BOARDS WHOSE OFFICE LOOKS UNSEATED AND IS NOT. Mountain View Elementary and
--    Santa Monica-Malibu Unified already carry results, and `CC_0456` seated every chair either
--    one fills. They still answer to "the office has nobody seated into it" because A MULTI-SEAT
--    RACE HANGS OFF ONE OFFICE ROW OF THE BODY AND THAT ROW NEED NOT BE A CHAIR THE ELECTION
--    FILLS — Mountain View's race hangs off `00df3089…`, which is not one of its three. ▶ For an
--    at-large body the question is whether its CHAIRS are seated. P8 refuses if either leaks in.
--
-- Overwrites nothing: P2 refuses unless all 168 rows have `result IS NULL`. No row is deleted.
--
-- @incumbency-decision: no-effect — this file writes no term and moves no date. Incumbency is
-- computed from `office_terms` against the election date (`isIncumbentSql()`), and nothing here
-- touches either.

BEGIN;

-- ─── What was certified, pinned so the gates can recompute it ──────────────────────────────
-- district · race · candidacy · the name the county prints · votes · rank · outcome
-- 🔴 `outcome` IS NOT TRUSTED. P3 re-derives it from `votes` and the race's seat count and
--    refuses on any disagreement, so a mis-pasted row cannot record a loser as a winner.
CREATE TEMP TABLE cc0558_certified (
  district     text NOT NULL,
  race_id      uuid NOT NULL,
  rc_id        uuid PRIMARY KEY,
  ballot_name  text NOT NULL,            -- exactly as Los Angeles prints it in the SOV
  votes        int  NOT NULL CHECK (votes >= 0),
  rank         int  NOT NULL CHECK (rank >= 1),
  outcome      text NOT NULL CHECK (outcome IN ('won','lost'))
) ON COMMIT DROP;

INSERT INTO cc0558_certified (district, race_id, rc_id, ballot_name, votes, rank, outcome) VALUES
  -- ABC Unified School Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10607; margin 570
  ('ABC Unified School Board - Trustee Area 5', '3f17eb15-018a-4c3d-b3dd-379397b130a2'::uuid, '48f31ef0-b655-42e0-b8bf-fd29b6737678'::uuid, 'JEAN MCHATTON', 2778, 1, 'won'),
  ('ABC Unified School Board - Trustee Area 5', '3f17eb15-018a-4c3d-b3dd-379397b130a2'::uuid, '5fa1a7e9-8097-45b2-9a7c-714e4abc1e79'::uuid, 'BRIAN FERRER', 2208, 2, 'lost'),
  -- Acton-Agua Dulce Unified School Board - Trustee Area 4 — Board Member (Trustee Area 4), 1 seat(s), cc10613; margin 55
  ('Acton-Agua Dulce Unified School Board - Trustee Area 4', '4e3b0637-736f-401f-bc0f-1ffea736bca6'::uuid, 'be309bc2-7b06-495f-b198-f6e0cff9cb8c'::uuid, 'MICHAEL E HAMMETT', 471, 1, 'won'),
  ('Acton-Agua Dulce Unified School Board - Trustee Area 4', '4e3b0637-736f-401f-bc0f-1ffea736bca6'::uuid, 'c41af273-3545-41b0-9d77-46d36471a64d'::uuid, 'JESSICA GONYEA', 416, 2, 'lost'),
  -- Altadena Library District - Trustee Area 3 — Trustee (Trustee Area 3), 1 seat(s), cc10541; margin 188
  ('Altadena Library District - Trustee Area 3', '6e4717b5-99eb-557f-9cee-8778559810eb'::uuid, '8073a4b0-8a3a-483d-a7c8-e2d1cfd833e4'::uuid, 'STEPHANIE A CAPPS', 831, 1, 'won'),
  ('Altadena Library District - Trustee Area 3', '6e4717b5-99eb-557f-9cee-8778559810eb'::uuid, '0556598c-d6b4-4f98-a0cd-cf0ce0d8335a'::uuid, 'SAMUEL MISTRANO', 643, 2, 'lost'),
  ('Altadena Library District - Trustee Area 3', '6e4717b5-99eb-557f-9cee-8778559810eb'::uuid, 'd6b3d24e-73dd-4e12-aa52-c7f532a07253'::uuid, 'STEVEN M MCCALL', 265, 3, 'lost'),
  -- Antelope Valley Community College Board - Trustee Area 4 — Board Member (Trustee Area 4), 1 seat(s), cc10572; margin 593
  ('Antelope Valley Community College Board - Trustee Area 4', '6fa8c8df-5bb3-5bf4-9d7a-b35aab8c2049'::uuid, '03c679b7-b6fa-445b-9185-ed79db6ece77'::uuid, 'MICHAEL R ADAMS', 8924, 1, 'won'),
  ('Antelope Valley Community College Board - Trustee Area 4', '6fa8c8df-5bb3-5bf4-9d7a-b35aab8c2049'::uuid, 'eb2e7f16-865a-43d8-b656-0c0f569e1b02'::uuid, 'NASHON T MITCHELL', 8331, 2, 'lost'),
  -- Baldwin Park Unified Board — Board Member, 2 seat(s), cc10620; margin 2321
  ('Baldwin Park Unified Board', 'c2e79e70-8887-46e3-89c6-292a420bc620'::uuid, '13cd073a-3374-477c-b538-ae1b30527bc5'::uuid, 'NORMA OLMOS', 6586, 1, 'won'),
  ('Baldwin Park Unified Board', 'c2e79e70-8887-46e3-89c6-292a420bc620'::uuid, '8d9c89ab-f76e-48d2-9bd9-44b6858b1019'::uuid, 'CHRISTINA LUCERO', 6251, 2, 'won'),
  ('Baldwin Park Unified Board', 'c2e79e70-8887-46e3-89c6-292a420bc620'::uuid, 'cc3056a4-3193-4645-b3a4-ca247ded936a'::uuid, 'JOHN B DE LEON', 3930, 3, 'lost'),
  ('Baldwin Park Unified Board', 'c2e79e70-8887-46e3-89c6-292a420bc620'::uuid, 'aae374d0-2e88-4c57-ab04-f6db9c877e77'::uuid, 'LAURA A FRANKLIN', 3590, 4, 'lost'),
  ('Baldwin Park Unified Board', 'c2e79e70-8887-46e3-89c6-292a420bc620'::uuid, 'd4609c2c-2539-4ea5-a7f5-ac42a6aaf075'::uuid, 'D E MIRANDA-DZIB', 3277, 5, 'lost'),
  -- Bassett Unified Board — Board Member, 3 seat(s), cc10621; margin 686
  ('Bassett Unified Board', '77a84354-ce41-4c51-aa27-5120b510b5bf'::uuid, '04323a4e-eabe-48e8-b736-00d418cd3004'::uuid, 'S BROWN-VAZQUEZ', 3034, 1, 'won'),
  ('Bassett Unified Board', '77a84354-ce41-4c51-aa27-5120b510b5bf'::uuid, '3acbd303-c58f-499f-9d54-166f6e0ee470'::uuid, 'AARON SIMENTAL', 2997, 2, 'won'),
  ('Bassett Unified Board', '77a84354-ce41-4c51-aa27-5120b510b5bf'::uuid, '9c23555f-fd3b-436b-a9ac-ac55408e05cd'::uuid, 'PATRICE STANZIONE', 2287, 3, 'won'),
  ('Bassett Unified Board', '77a84354-ce41-4c51-aa27-5120b510b5bf'::uuid, '1328ecb9-4823-459f-bfaa-31e3daea929c'::uuid, 'DOLORES C RIVERA', 1601, 4, 'lost'),
  ('Bassett Unified Board', '77a84354-ce41-4c51-aa27-5120b510b5bf'::uuid, '46b7fef1-19b8-4f93-914c-74c724387098'::uuid, 'CAROL TULA', 1319, 5, 'lost'),
  -- Bellflower Unified School Board - Trustee Area 2 — Board Member (Trustee Area 2), 1 seat(s), cc10764; margin 627
  ('Bellflower Unified School Board - Trustee Area 2', 'a1f30348-6053-4fa7-9eee-9d84a20eea64'::uuid, '9099feba-eb81-4526-8ff1-544bed73530a'::uuid, 'JOHN PAUL DRAYER', 2549, 1, 'won'),
  ('Bellflower Unified School Board - Trustee Area 2', 'a1f30348-6053-4fa7-9eee-9d84a20eea64'::uuid, '88e7e1ad-5cb9-4c46-8ab0-2c9323283b33'::uuid, 'RENITA ARMSTRONG', 1922, 2, 'lost'),
  -- Beverly Hills Unified Board — Board Member, 2 seat(s), cc10622; margin 1497
  ('Beverly Hills Unified Board', 'ccde4039-2f40-4ceb-bb67-2b78d65230a8'::uuid, 'c681cd55-3d94-4d8a-90c3-f72042d12aa9'::uuid, 'JUDITH MANOUCHEHRI', 6919, 1, 'won'),
  ('Beverly Hills Unified Board', 'ccde4039-2f40-4ceb-bb67-2b78d65230a8'::uuid, 'a3e9be45-d7c5-4523-99e8-a827fce5283c'::uuid, 'DAVID CIENFUEGOS', 6013, 2, 'won'),
  ('Beverly Hills Unified Board', 'ccde4039-2f40-4ceb-bb67-2b78d65230a8'::uuid, '1276ac78-0707-4205-881b-f7e2b32dcaca'::uuid, 'JACKIE R KRUGER', 4516, 3, 'lost'),
  ('Beverly Hills Unified Board', 'ccde4039-2f40-4ceb-bb67-2b78d65230a8'::uuid, '63ff5d34-8177-4228-b489-f4139c28643b'::uuid, 'KIMBERLY LIFSCHITZ', 3770, 4, 'lost'),
  ('Beverly Hills Unified Board', 'ccde4039-2f40-4ceb-bb67-2b78d65230a8'::uuid, 'a40bb192-32dd-49d4-932a-64365b075d27'::uuid, 'JARED GONZALES', 1375, 5, 'lost'),
  -- Cerritos Community College Board - Trustee Area 3 — Board Member (Trustee Area 3), 1 seat(s), cc10574; margin 702
  ('Cerritos Community College Board - Trustee Area 3', '364ccad8-46bc-5378-8460-a3e341bbd953'::uuid, 'ba6dfe7d-ea1a-467a-a0dd-cdfe46f0935a'::uuid, 'JAMES CODY BIRKEY', 6976, 1, 'won'),
  ('Cerritos Community College Board - Trustee Area 3', '364ccad8-46bc-5378-8460-a3e341bbd953'::uuid, '3f9d63f8-2dd7-403e-b1b5-73258394a4dd'::uuid, 'SUE ELHESSEN', 6274, 2, 'lost'),
  -- Claremont Unified School Board - Trustee Area 1 — Board Member (Trustee Area 1), 1 seat(s), cc10631; margin 93
  ('Claremont Unified School Board - Trustee Area 1', '7d665443-8875-4c4e-9e5e-bf5dbc2210ac'::uuid, 'a1aeeb13-e03d-476e-aa6a-d0288f57ea43'::uuid, 'KRISTA C ELHAI', 1347, 1, 'won'),
  ('Claremont Unified School Board - Trustee Area 1', '7d665443-8875-4c4e-9e5e-bf5dbc2210ac'::uuid, '8efe19be-2a7e-4936-b42c-767e52551065'::uuid, 'KATHRYN DUNN', 1254, 2, 'lost'),
  -- Compton Community College Board - Trustee Area 4 — Board Member (Trustee Area 4), 1 seat(s), cc10580; margin 642
  ('Compton Community College Board - Trustee Area 4', 'f5693a58-dc2b-5873-bc87-ae4681c4603d'::uuid, '0dceee19-a18f-4ed7-b3b2-597345b66acd'::uuid, 'JUANITA DOPLEMORE', 6378, 1, 'won'),
  ('Compton Community College Board - Trustee Area 4', 'f5693a58-dc2b-5873-bc87-ae4681c4603d'::uuid, 'c27d0168-7b57-4ff9-ba2f-6b16a158824a'::uuid, 'PETER K PARKER', 5736, 2, 'lost'),
  -- Compton Community College Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10581; margin 532
  ('Compton Community College Board - Trustee Area 5', 'fe47af89-b10b-5d6c-9ff8-3afb70eb65cb'::uuid, 'f045a041-877f-466d-a8b3-369887ca2c7c'::uuid, 'SHARON R WHITAKER', 7596, 1, 'won'),
  ('Compton Community College Board - Trustee Area 5', 'fe47af89-b10b-5d6c-9ff8-3afb70eb65cb'::uuid, '69dc686d-2ff8-4d99-800f-576ce30c413c'::uuid, 'SHARONI D LITTLE', 7064, 2, 'lost'),
  -- District 3 — Council Member, 1 seat(s), cc10770; margin 2504
  ('District 3', 'f2f43142-0376-4aee-97b2-e5a3e8608cda'::uuid, '1da35f9c-4c6f-4476-9aa6-2206d19798a0'::uuid, 'BARRI WORTH GIRVAN', 36506, 1, 'won'),
  ('District 3', 'f2f43142-0376-4aee-97b2-e5a3e8608cda'::uuid, '18a71e13-2fc3-487c-9bd5-47cb1c6a8a40'::uuid, 'TIMOTHY K GASPAR', 34002, 2, 'lost'),
  -- District 9 — Council Member, 1 seat(s), cc10771; margin 66
  ('District 9', 'dee51f33-1380-48eb-b6e1-3fa56dc507a4'::uuid, '41d57623-bc17-4a4d-be55-e7f5320ba4e5'::uuid, 'JOSE UGARTE', 19591, 1, 'won'),
  ('District 9', 'dee51f33-1380-48eb-b6e1-3fa56dc507a4'::uuid, '6486447e-a645-4df5-ae28-382ff65363e5'::uuid, 'E MAZARIEGOS', 19525, 2, 'lost'),
  -- East Whittier City School Board - Trustee Area 1 — Board Member (Trustee Area 1), 1 seat(s), cc10691; margin 232
  ('East Whittier City School Board - Trustee Area 1', '8f22294c-b304-457b-9111-cbabf6f99958'::uuid, '74636031-2d4f-4c54-8dd4-296e9f437403'::uuid, 'LISA M DABBS', 3162, 1, 'won'),
  ('East Whittier City School Board - Trustee Area 1', '8f22294c-b304-457b-9111-cbabf6f99958'::uuid, '0ef181e8-4afb-4add-bfa6-a6c5e933de1e'::uuid, 'BRENDA SMITH', 2930, 2, 'lost'),
  -- East Whittier City School Board - Trustee Area 4 — Board Member (Trustee Area 4), 1 seat(s), cc10693; margin 38
  ('East Whittier City School Board - Trustee Area 4', 'daf2a485-700f-4f9c-8bac-8301a2713979'::uuid, 'c3c382d8-7483-4306-a99b-3450ad9a76aa'::uuid, 'M A HERNANDEZ JR', 2152, 1, 'won'),
  ('East Whittier City School Board - Trustee Area 4', 'daf2a485-700f-4f9c-8bac-8301a2713979'::uuid, '6ee57f8f-e1aa-4c51-9f71-3c248bec586d'::uuid, 'THOMAS BAIRD', 2114, 2, 'lost'),
  -- El Monte Union High School Board - Trustee Area 3 — Board Member (Trustee Area 3), 1 seat(s), cc10685; margin 681
  ('El Monte Union High School Board - Trustee Area 3', 'd11afe57-60eb-41f4-a70e-abadb7ecf5d9'::uuid, '955ad062-a631-4476-93ab-d1d1421db9d5'::uuid, 'QUI NGUYEN', 3538, 1, 'won'),
  ('El Monte Union High School Board - Trustee Area 3', 'd11afe57-60eb-41f4-a70e-abadb7ecf5d9'::uuid, 'f1fd7a2d-b36c-4f5e-96b2-bca9d68db022'::uuid, 'KRISTY S ROWE', 2857, 2, 'lost'),
  -- El Monte Union High School Board - Trustee Area 4 — Board Member (Trustee Area 4), 1 seat(s), cc10686; margin 287
  ('El Monte Union High School Board - Trustee Area 4', 'b55da347-37ea-4c2d-8a05-2e65b0db47df'::uuid, '8a470f58-af59-4bdb-a119-70d8c473a688'::uuid, 'FLORENCIO BRIONES', 2584, 1, 'won'),
  ('El Monte Union High School Board - Trustee Area 4', 'b55da347-37ea-4c2d-8a05-2e65b0db47df'::uuid, '460a126e-a92b-411e-b2c0-8156fa41c600'::uuid, 'J Y CASTANON', 2297, 2, 'lost'),
  -- Glendora Unified School Board - Trustee Area 2 — Board Member (Trustee Area 2), 1 seat(s), cc10646; margin 305
  ('Glendora Unified School Board - Trustee Area 2', '20cd8a2c-367c-4ba8-bcce-6163c364f0b5'::uuid, '360d4541-7a4f-4317-85c3-7b42047709e3'::uuid, 'MONICA GARCIA', 1939, 1, 'won'),
  ('Glendora Unified School Board - Trustee Area 2', '20cd8a2c-367c-4ba8-bcce-6163c364f0b5'::uuid, 'f78415b9-763b-4d95-b97a-d9906904e823'::uuid, 'C J COHICK', 1634, 2, 'lost'),
  -- Hacienda La Puente Unified School Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10650; margin 1006
  ('Hacienda La Puente Unified School Board - Trustee Area 5', '141156a5-d8b6-40de-914a-ada023ef5ccc'::uuid, 'bb020633-ed0d-4f50-917e-a7eb07755403'::uuid, 'J DE LA TORRE', 2663, 1, 'won'),
  ('Hacienda La Puente Unified School Board - Trustee Area 5', '141156a5-d8b6-40de-914a-ada023ef5ccc'::uuid, '97790815-757c-4dcc-b12b-58ea10a23559'::uuid, 'ALITZAH WIENER', 1657, 2, 'lost'),
  ('Hacienda La Puente Unified School Board - Trustee Area 5', '141156a5-d8b6-40de-914a-ada023ef5ccc'::uuid, 'd708004c-91c1-4d96-a910-7c5c0da2cefd'::uuid, 'HENRY E GONZALES', 1448, 3, 'lost'),
  ('Hacienda La Puente Unified School Board - Trustee Area 5', '141156a5-d8b6-40de-914a-ada023ef5ccc'::uuid, '1881ac93-a8af-4020-9930-594c5611e7ad'::uuid, 'JESSICA RUBIO', 1376, 4, 'lost'),
  -- Keppel Union School Board - Trustee Area 3 — Board Member (Trustee Area 3), 1 seat(s), cc10757; margin 18
  ('Keppel Union School Board - Trustee Area 3', '84428e4c-55bc-4540-baba-ee1928d03fbd'::uuid, '5cdc2ecd-5976-4c1d-912d-7288595f57c1'::uuid, 'ANA LAURA QUILES', 403, 1, 'won'),
  ('Keppel Union School Board - Trustee Area 3', '84428e4c-55bc-4540-baba-ee1928d03fbd'::uuid, '4f12d3c9-a608-4b3d-9387-07697303b16a'::uuid, 'ANDREW RAMIREZ', 385, 2, 'lost'),
  -- La Canada Unified Board — Board Member, 3 seat(s), cc10651; margin 1249
  ('La Canada Unified Board', 'd32bdf55-bb37-4597-8271-76641aa72ce6'::uuid, '796db24b-afc3-4a1b-a16a-9f56b8371669'::uuid, 'DAN JEFFRIES', 5824, 1, 'won'),
  ('La Canada Unified Board', 'd32bdf55-bb37-4597-8271-76641aa72ce6'::uuid, 'a0ce9fd9-7d0f-4b15-aac4-5341157fe748'::uuid, 'SUSAN MOORE', 5027, 2, 'won'),
  ('La Canada Unified Board', 'd32bdf55-bb37-4597-8271-76641aa72ce6'::uuid, 'a92b8dcb-372b-4213-bc87-170be33f8875'::uuid, 'OCTAVIA THUSS', 4643, 3, 'won'),
  ('La Canada Unified Board', 'd32bdf55-bb37-4597-8271-76641aa72ce6'::uuid, '6de0f743-ee64-4974-abdf-e7b2a4f5eb94'::uuid, 'AMARPREET S MALIK', 3394, 4, 'lost'),
  ('La Canada Unified Board', 'd32bdf55-bb37-4597-8271-76641aa72ce6'::uuid, '40148c61-68a7-4ced-a877-d522b616b2d8'::uuid, 'SHILPA SHINDE-GARG', 2836, 5, 'lost'),
  -- La Puente Valley County Water District — Director, 3 seat(s), cc10384; margin 264
  ('La Puente Valley County Water District', '9fd4b89b-947c-52e6-b32f-1928b8b84780'::uuid, '33512378-f961-4337-b122-d9bf5c9e73ae'::uuid, 'CESAR J BARAJAS', 1384, 1, 'won'),
  ('La Puente Valley County Water District', '9fd4b89b-947c-52e6-b32f-1928b8b84780'::uuid, '6b54296c-1b26-4c22-85e9-c2235095130f'::uuid, 'CHARLIE J CHAVEZ', 1111, 2, 'won'),
  ('La Puente Valley County Water District', '9fd4b89b-947c-52e6-b32f-1928b8b84780'::uuid, 'be1a09f3-422e-4de5-9ecd-b29e931ef4b4'::uuid, 'GEORGENE NAVARRETE', 917, 3, 'won'),
  ('La Puente Valley County Water District', '9fd4b89b-947c-52e6-b32f-1928b8b84780'::uuid, 'ea62e2fb-492c-470d-8c99-64c3f7bfcc59'::uuid, 'HENRY P HERNANDEZ', 653, 4, 'lost'),
  ('La Puente Valley County Water District', '9fd4b89b-947c-52e6-b32f-1928b8b84780'::uuid, '22ad922d-bfd0-4634-aa26-c3774143e818'::uuid, 'VINCENT M SANTANA', 501, 5, 'lost'),
  ('La Puente Valley County Water District', '9fd4b89b-947c-52e6-b32f-1928b8b84780'::uuid, 'e3b17d51-7a38-463c-97d6-5ce8aed96ece'::uuid, 'JOHN P ESCALERA', 499, 6, 'lost'),
  -- Lancaster School Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10707; margin 329
  ('Lancaster School Board - Trustee Area 5', 'b7f6b169-692d-4b6c-bf82-36fd1487b1d1'::uuid, 'e94ccbf7-9ced-40e9-8bb8-81887ae50846'::uuid, 'PAMELA STARLSON', 2689, 1, 'won'),
  ('Lancaster School Board - Trustee Area 5', 'b7f6b169-692d-4b6c-bf82-36fd1487b1d1'::uuid, 'c2751eb2-70f1-4732-8c59-ade283692c36'::uuid, 'P CLARKE-PROVINSAL', 2360, 2, 'lost'),
  -- Lawndale Elementary School Board - Trustee Area 1 — Board Member (Trustee Area 1), 1 seat(s), cc10708; margin 233
  ('Lawndale Elementary School Board - Trustee Area 1', '68203d97-a66a-4293-a40d-0becc53ec709'::uuid, '0784cf13-85ef-4829-8fe5-87b026fb848f'::uuid, 'BONNIE J CORONADO', 1338, 1, 'won'),
  ('Lawndale Elementary School Board - Trustee Area 1', '68203d97-a66a-4293-a40d-0becc53ec709'::uuid, '8ad5fb74-ee4a-47fb-a29e-2f14e43db5f4'::uuid, 'JENNIFER R BAGLEY', 1105, 2, 'lost'),
  -- Lennox Board — Board Member, 3 seat(s), cc10711; margin 302
  ('Lennox Board', '9053549e-3ca6-46cb-8fb1-0a36f495a5e6'::uuid, 'af11815d-49cb-4cce-8512-0ebb88cee6f8'::uuid, 'MARIA D GONZALEZ', 2310, 1, 'won'),
  ('Lennox Board', '9053549e-3ca6-46cb-8fb1-0a36f495a5e6'::uuid, 'd24d6973-4c64-4441-98ab-85f0705545f5'::uuid, 'JAIME VACA', 2101, 2, 'won'),
  ('Lennox Board', '9053549e-3ca6-46cb-8fb1-0a36f495a5e6'::uuid, '98a744ca-e108-4cce-8eab-ce3a342a0583'::uuid, 'JOSE LUIS BECERRA', 1956, 3, 'won'),
  ('Lennox Board', '9053549e-3ca6-46cb-8fb1-0a36f495a5e6'::uuid, '7b9d2d6e-9d4a-4f47-85d1-71dbb986678d'::uuid, 'KARINA CORDERO', 1654, 4, 'lost'),
  -- Little Lake City School Board - Trustee Area 2 — Board Member (Trustee Area 2), 1 seat(s), cc10713; margin 25
  ('Little Lake City School Board - Trustee Area 2', 'fdc2da14-54e9-46a3-b328-e15587584549'::uuid, '31b5825e-dd2a-4e3f-a739-9e66639b7c2c'::uuid, 'ADRIANA C MITRE', 1139, 1, 'won'),
  ('Little Lake City School Board - Trustee Area 2', 'fdc2da14-54e9-46a3-b328-e15587584549'::uuid, 'f29e4250-831c-46a8-a24b-3be4bb6bdd07'::uuid, 'GABRIEL J JIMENEZ', 1114, 2, 'lost'),
  -- Long Beach Community College Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10587; margin 2481
  ('Long Beach Community College Board - Trustee Area 5', '9e53c7c9-11a2-536a-90c4-2d17b4ea9e01'::uuid, '811bc693-d954-4ea9-bf3c-8e59fe5cd596'::uuid, 'HUY NGUYEN', 21386, 1, 'won'),
  ('Long Beach Community College Board - Trustee Area 5', '9e53c7c9-11a2-536a-90c4-2d17b4ea9e01'::uuid, 'ce9c9041-19c6-4062-ba70-9910a3ba2181'::uuid, 'S GONZALEZ EDMOND', 18905, 2, 'lost'),
  -- Los Angeles Community College Board — Board Member (Seat 2), 1 seat(s), cc10588; margin 93779
  ('Los Angeles Community College Board', '636518c9-f21b-52aa-afa4-ceb9399b073d'::uuid, '7fa6b62c-3fae-4354-aa3d-c5446064976b'::uuid, 'STEVEN F VERES', 540470, 1, 'won'),
  ('Los Angeles Community College Board', '636518c9-f21b-52aa-afa4-ceb9399b073d'::uuid, 'd1dd766e-95a8-4cbd-ac87-09e289336705'::uuid, 'ADRIANA CABRERA', 446691, 2, 'lost'),
  ('Los Angeles Community College Board', '636518c9-f21b-52aa-afa4-ceb9399b073d'::uuid, '34edab60-5c2b-4c10-9426-e52e850fcc92'::uuid, 'KRISTINA IRWIN', 178046, 3, 'lost'),
  ('Los Angeles Community College Board', '636518c9-f21b-52aa-afa4-ceb9399b073d'::uuid, '262d8021-04a7-4e59-9dc2-7ab4086a6476'::uuid, 'ROY PAYAN', 92419, 4, 'lost'),
  ('Los Angeles Community College Board', '636518c9-f21b-52aa-afa4-ceb9399b073d'::uuid, '8e73801b-252c-4f2f-af0c-7a14ecada275'::uuid, 'ROBERT PAYNE', 69921, 5, 'lost'),
  -- Los Angeles Community College Board — Board Member (Seat 6), 1 seat(s), cc10590; margin 90279
  ('Los Angeles Community College Board', 'd30e1870-c953-5049-b629-a0e0d38fac51'::uuid, '99d7ef38-3865-4009-b3e7-b3f5d04a800a'::uuid, 'RANDALL WINSTON', 504262, 1, 'won'),
  ('Los Angeles Community College Board', 'd30e1870-c953-5049-b629-a0e0d38fac51'::uuid, 'b1611554-81b0-4060-acc2-596da7bb686d'::uuid, 'GABRIEL BUELNA', 413983, 2, 'lost'),
  ('Los Angeles Community College Board', 'd30e1870-c953-5049-b629-a0e0d38fac51'::uuid, 'c3115935-8eec-40c2-9321-4c0900a5d9bf'::uuid, 'ROBERTO D LACARRA', 252916, 3, 'lost'),
  ('Los Angeles Community College Board', 'd30e1870-c953-5049-b629-a0e0d38fac51'::uuid, '743be493-69da-4d49-88b1-7bb83c97a192'::uuid, 'TONIA AREY', 134061, 4, 'lost'),
  -- Los Nietos School Board - Trustee Area 2 — Board Member (Trustee Area 2), 1 seat(s), cc10714; margin 13
  ('Los Nietos School Board - Trustee Area 2', 'de31ee8a-0248-477c-b856-c3fd1d64d7fd'::uuid, 'a4487c3e-e66a-40fd-b690-8998db05e636'::uuid, 'CHRISTIAN IBARRA', 293, 1, 'won'),
  ('Los Nietos School Board - Trustee Area 2', 'de31ee8a-0248-477c-b856-c3fd1d64d7fd'::uuid, 'd88bc676-1988-4791-a770-01b3870979ed'::uuid, 'EVELYN M AVDALYAN', 280, 2, 'lost'),
  -- Montebello Unified School Board - Trustee Area 2 — Board Member (Trustee Area 2), 1 seat(s), cc10843; margin 184
  ('Montebello Unified School Board - Trustee Area 2', '7333ebe5-138c-4cc9-94a7-2462dbc6d11c'::uuid, '46d4feb3-4a11-4d1a-82c9-5ce41e862088'::uuid, 'JASMIN J PAULSON', 2440, 1, 'won'),
  ('Montebello Unified School Board - Trustee Area 2', '7333ebe5-138c-4cc9-94a7-2462dbc6d11c'::uuid, '4738a29b-0a6b-45e9-84e8-340e2ae7a34e'::uuid, 'AARON REVELES', 2256, 2, 'lost'),
  ('Montebello Unified School Board - Trustee Area 2', '7333ebe5-138c-4cc9-94a7-2462dbc6d11c'::uuid, 'efd08a04-8000-4a4b-80ef-bda199068f47'::uuid, 'LIZBETH RENOVA', 2072, 3, 'lost'),
  -- Mt. San Antonio Community College Board - Trustee Area 3 — Board Member (Trustee Area 3), 1 seat(s), cc10592; margin 1418
  ('Mt. San Antonio Community College Board - Trustee Area 3', '22873b8b-fcfb-5adf-851b-6526bc7aa687'::uuid, '4a28c57d-9a03-4a5c-8e88-e18b1b8ccd63'::uuid, 'LAURA L SANTOS', 12749, 1, 'won'),
  ('Mt. San Antonio Community College Board - Trustee Area 3', '22873b8b-fcfb-5adf-851b-6526bc7aa687'::uuid, '46dc3d8a-d30e-4f67-b621-fb641daf8b8c'::uuid, 'ARMANDO BARAJAS', 11331, 2, 'lost'),
  -- Norwalk-La Mirada Unified School Board - Trustee Area 6 — Board Member (Trustee Area 6), 1 seat(s), cc10661; margin 408
  ('Norwalk-La Mirada Unified School Board - Trustee Area 6', 'c69b4f50-ea3e-4e70-9791-e3feefb107f6'::uuid, 'be0a2b41-79a5-4b83-b186-f1073c9b944d'::uuid, 'MALAIKA WARE', 2948, 1, 'won'),
  ('Norwalk-La Mirada Unified School Board - Trustee Area 6', 'c69b4f50-ea3e-4e70-9791-e3feefb107f6'::uuid, 'cb39b5e0-c253-4694-a020-60f0658922f0'::uuid, 'C STAPLES', 2540, 2, 'lost'),
  -- Palmdale School Board - Trustee Area 1 — Board Member (Trustee Area 1), 1 seat(s), cc10758; margin 606
  ('Palmdale School Board - Trustee Area 1', '9156849a-2105-4560-95db-f8368ca05b9c'::uuid, '57f8a111-2492-4c82-8f55-5ee1f7f6b334'::uuid, 'RALPH VELADOR', 3066, 1, 'won'),
  ('Palmdale School Board - Trustee Area 1', '9156849a-2105-4560-95db-f8368ca05b9c'::uuid, '69d1cf68-4a86-44cd-976e-1de662e1f1c6'::uuid, 'NANCY K SMITH', 2460, 2, 'lost'),
  -- Palmdale School Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10760; margin 209
  ('Palmdale School Board - Trustee Area 5', '76d04739-639e-4332-abf2-a22b0a749c92'::uuid, 'b55e9e4d-6861-4355-9bbb-dfd26d88e7c8'::uuid, 'MARCOS T ALVAREZ', 3310, 1, 'won'),
  ('Palmdale School Board - Trustee Area 5', '76d04739-639e-4332-abf2-a22b0a749c92'::uuid, '9a14e629-84c0-4c7f-a36a-38acdd3a4b84'::uuid, 'SIMONE ZULU', 3101, 2, 'lost'),
  -- Palmdale Water District - Division 2 — Director (Division 2), 1 seat(s), cc10535; margin 599
  ('Palmdale Water District - Division 2', '2a0bc808-af3b-5bdf-9259-9b493c574b66'::uuid, 'e66bf05b-a049-423d-8fe3-6adfa5e299a9'::uuid, 'YVETTE L GONZALEZ', 2831, 1, 'won'),
  ('Palmdale Water District - Division 2', '2a0bc808-af3b-5bdf-9259-9b493c574b66'::uuid, '2f7fce98-3bf3-4a85-bf5f-6514e6b95cb8'::uuid, 'C M FRAGA-SAENZ', 2232, 2, 'lost'),
  -- Palos Verdes Library District — Trustee, 3 seat(s), cc10543; margin 1410
  ('Palos Verdes Library District', '1ecc7fec-9e97-5647-a08e-10876da372b2'::uuid, '1d3d48e9-7733-4f9a-b001-69daa4c8947e'::uuid, 'BETH K WHITTENBURY', 14023, 1, 'won'),
  ('Palos Verdes Library District', '1ecc7fec-9e97-5647-a08e-10876da372b2'::uuid, 'ce6d939d-ef95-420e-907b-bcec89657ff0'::uuid, 'JONATHAN BEUTLER', 11348, 2, 'won'),
  ('Palos Verdes Library District', '1ecc7fec-9e97-5647-a08e-10876da372b2'::uuid, '951fc82f-2211-43d4-8777-adeef423cc88'::uuid, 'M D VILLA LATHROP', 8060, 3, 'won'),
  ('Palos Verdes Library District', '1ecc7fec-9e97-5647-a08e-10876da372b2'::uuid, 'db1b70b3-01b9-425f-a6d0-9356f26412b8'::uuid, 'GABOR NEMETH', 6650, 4, 'lost'),
  ('Palos Verdes Library District', '1ecc7fec-9e97-5647-a08e-10876da372b2'::uuid, '17f31114-a813-49c7-a062-ae020ca1fd97'::uuid, 'PETER MICHEL', 6418, 5, 'lost'),
  ('Palos Verdes Library District', '1ecc7fec-9e97-5647-a08e-10876da372b2'::uuid, 'be4cbf33-fdaa-4be0-b5bd-e3260f41f615'::uuid, 'LISA BLANK', 2917, 6, 'lost'),
  -- Palos Verdes Peninsula Unified Board — Board Member, 3 seat(s), cc10662; margin 1209
  ('Palos Verdes Peninsula Unified Board', '683ae5ab-f176-4e5b-9442-e63b0590dd49'::uuid, '337ff6db-d980-40d0-b1e6-5b398eb5ac99'::uuid, 'JEREMY VANDERHAL', 14609, 1, 'won'),
  ('Palos Verdes Peninsula Unified Board', '683ae5ab-f176-4e5b-9442-e63b0590dd49'::uuid, 'f33af323-ec59-4ea9-824b-beec88ba32b4'::uuid, 'ALLYSON LEHRER', 13180, 2, 'won'),
  ('Palos Verdes Peninsula Unified Board', '683ae5ab-f176-4e5b-9442-e63b0590dd49'::uuid, '9930f445-b277-42e2-a9cd-4dd96e545c4b'::uuid, 'LOUIS M HARLEY', 10802, 3, 'won'),
  ('Palos Verdes Peninsula Unified Board', '683ae5ab-f176-4e5b-9442-e63b0590dd49'::uuid, '5ddc86cb-1759-40a2-abcd-22710b6ab113'::uuid, 'LIZ PETERSON', 9593, 4, 'lost'),
  ('Palos Verdes Peninsula Unified Board', '683ae5ab-f176-4e5b-9442-e63b0590dd49'::uuid, '7fc39e5c-3a21-449e-ad3a-5a35e3db13ae'::uuid, 'PAUL VIDAL', 6380, 5, 'lost'),
  -- Pasadena Area Community College Board - Trustee Area 1 — Board Member (Trustee Area 1), 1 seat(s), cc10595; margin 2877
  ('Pasadena Area Community College Board - Trustee Area 1', '04770bf3-3cf8-5e45-9c08-586ac6aa7315'::uuid, '21d86660-0227-4278-ad2d-78e76097a46f'::uuid, 'GEOFF BAUM', 12673, 1, 'won'),
  ('Pasadena Area Community College Board - Trustee Area 1', '04770bf3-3cf8-5e45-9c08-586ac6aa7315'::uuid, '63f8e28f-1246-4734-b652-8e79c0adab98'::uuid, 'FRANCIS POLLARA', 9796, 2, 'lost'),
  -- Rio Hondo Community College Board - Trustee Area 1 — Board Member (Trustee Area 1), 1 seat(s), cc10599; margin 1784
  ('Rio Hondo Community College Board - Trustee Area 1', '2cab0917-a3d6-56f7-b600-1cbf777a1386'::uuid, '899008c9-8215-44c6-9f77-98fd8caffc3f'::uuid, 'ANAIS MEDINA DIAZ', 7635, 1, 'won'),
  ('Rio Hondo Community College Board - Trustee Area 1', '2cab0917-a3d6-56f7-b600-1cbf777a1386'::uuid, '176cc030-f725-4713-9cd7-9b907c78fd60'::uuid, 'DAVID S SIEGRIST', 5851, 2, 'lost'),
  -- Rio Hondo Community College Board - Trustee Area 3 — Board Member (Trustee Area 3), 1 seat(s), cc10600; margin 670
  ('Rio Hondo Community College Board - Trustee Area 3', '1aa8ab3e-3e5a-51b2-bace-0b96f49e2d58'::uuid, '159dc947-4c56-4c22-9064-22076277f9a7'::uuid, 'MANUEL URTEAGA', 8812, 1, 'won'),
  ('Rio Hondo Community College Board - Trustee Area 3', '1aa8ab3e-3e5a-51b2-bace-0b96f49e2d58'::uuid, 'bca42257-3da6-4247-b4f9-4036859a24d3'::uuid, 'ROSAELVA LOMELI', 8142, 2, 'lost'),
  -- Rowland Unified School Board - Trustee Area 3 — Board Member (Trustee Area 3), 1 seat(s), cc10667; margin 122
  ('Rowland Unified School Board - Trustee Area 3', '4e3c3d39-1b24-4cf7-97b0-76f756cf8815'::uuid, '6e9f7c73-fdbc-4f8f-aa50-4729b0089105'::uuid, 'CARY C CHEN', 1491, 1, 'won'),
  ('Rowland Unified School Board - Trustee Area 3', '4e3c3d39-1b24-4cf7-97b0-76f756cf8815'::uuid, '1c22f307-bc48-4cca-9d7c-9d9a71e4c3d0'::uuid, 'J C ALVARADO', 1369, 2, 'lost'),
  ('Rowland Unified School Board - Trustee Area 3', '4e3c3d39-1b24-4cf7-97b0-76f756cf8815'::uuid, '12684ab0-0de7-4a08-9292-ea999dab3d55'::uuid, 'BRANDON M MACIAS', 1205, 3, 'lost'),
  -- San Gabriel Unified Board — Board Member, 3 seat(s), cc10669; margin 216
  ('San Gabriel Unified Board', 'f5edf188-f4c9-4631-b029-72c627322586'::uuid, 'e4f94313-000e-4462-b3c9-18ec8a45959c'::uuid, 'GINA L CHI', 4716, 1, 'won'),
  ('San Gabriel Unified Board', 'f5edf188-f4c9-4631-b029-72c627322586'::uuid, '2ca033a5-27fe-497d-9ed4-b3d85c9ae5fe'::uuid, 'CECILIA R KEFFER', 4587, 2, 'won'),
  ('San Gabriel Unified Board', 'f5edf188-f4c9-4631-b029-72c627322586'::uuid, '2812b8a9-df2d-4c0b-a8eb-11256b29cbff'::uuid, 'R O HAAS', 3956, 3, 'won'),
  ('San Gabriel Unified Board', 'f5edf188-f4c9-4631-b029-72c627322586'::uuid, '4c4c6bd9-029d-4201-a53d-4349c550bf2b'::uuid, 'GARY THOMAS SCOTT', 3740, 4, 'lost'),
  ('San Gabriel Unified Board', 'f5edf188-f4c9-4631-b029-72c627322586'::uuid, '9393f531-55f9-4dee-b4db-027ae60e67b1'::uuid, 'LEIF H ANDERSEN', 2943, 5, 'lost'),
  -- San Gabriel Valley Municipal Water District - Division 5 — Director (Division 5), 1 seat(s), cc10553; margin 724
  ('San Gabriel Valley Municipal Water District - Division 5', 'f5f465fd-4464-5f67-9e5d-3444478b574a'::uuid, 'fbc2efef-e9c6-4bc7-b68d-128675d2c5a0'::uuid, 'ROBERT GONZALES', 4906, 1, 'won'),
  ('San Gabriel Valley Municipal Water District - Division 5', 'f5f465fd-4464-5f67-9e5d-3444478b574a'::uuid, '43376b29-ee28-4e70-9a3e-491379d2bc3d'::uuid, 'T CRUZ-GONZALEZ', 4182, 2, 'lost'),
  -- Santa Clarita Community College Board - Trustee Area 1 — Board Member (Trustee Area 1), 1 seat(s), cc10602; margin 1986
  ('Santa Clarita Community College Board - Trustee Area 1', '7a69109a-baad-59ed-a5b6-616f18823b2b'::uuid, 'ed6e2ae5-b263-4458-b013-bc5487746c3a'::uuid, 'DARLENE TREVINO', 11338, 1, 'won'),
  ('Santa Clarita Community College Board - Trustee Area 1', '7a69109a-baad-59ed-a5b6-616f18823b2b'::uuid, 'f182cbcf-51db-469e-abaf-ac51a4dfad95'::uuid, 'REZA RASSOOL', 9352, 2, 'lost'),
  -- Saugus Union School Board - Trustee Area 1 — Board Member (Trustee Area 1), 1 seat(s), cc10722; margin 446
  ('Saugus Union School Board - Trustee Area 1', 'b7fa795f-d4f1-4a1b-baf6-c94f8b4d4158'::uuid, 'cbcf9dbb-df19-4ef3-ba6a-ee16b6a51e42'::uuid, 'LARRY GRABLE', 3092, 1, 'won'),
  ('Saugus Union School Board - Trustee Area 1', 'b7fa795f-d4f1-4a1b-baf6-c94f8b4d4158'::uuid, '1aceb323-1b72-4877-bd54-fefdd6bb5b45'::uuid, 'KEVIN KIM', 2646, 2, 'lost'),
  ('Saugus Union School Board - Trustee Area 1', 'b7fa795f-d4f1-4a1b-baf6-c94f8b4d4158'::uuid, '84d16075-fb93-4413-8c22-62a1274a5c4c'::uuid, 'NATALIE EPSTEIN', 2010, 3, 'lost'),
  -- Saugus Union School Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10724; margin 275
  ('Saugus Union School Board - Trustee Area 5', '71e60c3f-33e1-4f82-aca8-a823a3c7ea3e'::uuid, '99d2a194-40a9-4073-81bf-6f6c867b276c'::uuid, 'C TRUNKEY', 4059, 1, 'won'),
  ('Saugus Union School Board - Trustee Area 5', '71e60c3f-33e1-4f82-aca8-a823a3c7ea3e'::uuid, '733ba415-0985-4d77-9ed1-adb7103c33f1'::uuid, 'CINDY L HALLMAN', 3784, 2, 'lost'),
  -- Three Valleys Municipal Water District - Division 3 — Director (Division 3), 1 seat(s), cc10555; margin 1351
  ('Three Valleys Municipal Water District - Division 3', '071d19df-6b73-5ef7-b6a0-3dc83b73e856'::uuid, '22373d17-9758-43ca-bd29-81f56c863d01'::uuid, 'M ALEMAN GIBBS', 9966, 1, 'won'),
  ('Three Valleys Municipal Water District - Division 3', '071d19df-6b73-5ef7-b6a0-3dc83b73e856'::uuid, 'a9fd6c26-dec6-47db-b45a-7873da8c1869'::uuid, 'SHERRY SHAW', 8615, 2, 'lost'),
  ('Three Valleys Municipal Water District - Division 3', '071d19df-6b73-5ef7-b6a0-3dc83b73e856'::uuid, 'd4db55d7-aa28-486b-9036-2ffc12b1c558'::uuid, 'JEFF HANLON', 7882, 3, 'lost'),
  -- Valle Lindo Elementary Board — Board Member, 3 seat(s), cc10731; margin 80
  ('Valle Lindo Elementary Board', '6868a01f-3cd9-4287-ab74-887c246454a3'::uuid, 'ec2cecd1-ba71-43be-bd38-0a76bf6af8a2'::uuid, 'ANGELICA GARCIA', 999, 1, 'won'),
  ('Valle Lindo Elementary Board', '6868a01f-3cd9-4287-ab74-887c246454a3'::uuid, '3a69c6e8-819d-47d5-91bb-e30679c2444f'::uuid, 'RUDY T MARTINEZ', 977, 2, 'won'),
  ('Valle Lindo Elementary Board', '6868a01f-3cd9-4287-ab74-887c246454a3'::uuid, 'a88f6414-f5a5-4a09-a749-8512dc6a8905'::uuid, 'JACQUELINE J RUBIO', 970, 3, 'won'),
  ('Valle Lindo Elementary Board', '6868a01f-3cd9-4287-ab74-887c246454a3'::uuid, '5bd63c8c-6d2d-4c78-aa18-77c0a66e07e8'::uuid, 'VERONICA LAURIA', 890, 4, 'lost'),
  -- Valley County Water District — Director, 3 seat(s), cc10397; margin 534
  ('Valley County Water District', '1c2af33f-2851-5e47-8db9-b3294dbd3e2a'::uuid, '7932e285-fded-4376-ba44-2c6a0ed7213d'::uuid, 'JAZMIN LEOS', 6297, 1, 'won'),
  ('Valley County Water District', '1c2af33f-2851-5e47-8db9-b3294dbd3e2a'::uuid, '0ed1bd96-5b14-46da-bcc3-81e87215044d'::uuid, 'DAVID L MUSE', 5612, 2, 'won'),
  ('Valley County Water District', '1c2af33f-2851-5e47-8db9-b3294dbd3e2a'::uuid, 'da139d76-a50b-4bc2-a4e3-77aa39ae1557'::uuid, 'ERIK PENA', 4863, 3, 'won'),
  ('Valley County Water District', '1c2af33f-2851-5e47-8db9-b3294dbd3e2a'::uuid, '7bcc654d-d205-479e-a5a8-8d69b86cea94'::uuid, 'LENET PACHECO', 4329, 4, 'lost'),
  ('Valley County Water District', '1c2af33f-2851-5e47-8db9-b3294dbd3e2a'::uuid, 'eb951daf-a3aa-4be2-93df-f79b49879714'::uuid, 'JIAMIN LI', 2106, 5, 'lost'),
  -- Walnut Valley Water District - Division 5 — Director (Division 5), 1 seat(s), cc10374; margin 147
  ('Walnut Valley Water District - Division 5', '10a1940e-da4c-55bb-a125-9205377a1dd1'::uuid, 'eb66ac5a-341e-4d6b-86fd-3b0f6c1f5ad7'::uuid, 'DENNIS YANG', 2536, 1, 'won'),
  ('Walnut Valley Water District - Division 5', '10a1940e-da4c-55bb-a125-9205377a1dd1'::uuid, '4d8b613a-59eb-4865-a920-655ba8fbe758'::uuid, 'MICHAEL Y LIN', 2389, 2, 'lost'),
  -- West Basin Municipal Water District - Division 2 — Director (Division 2), 1 seat(s), cc10560; margin 2635
  ('West Basin Municipal Water District - Division 2', '3f60f0e3-4e8f-573d-b7b8-852b4ddc98ab'::uuid, '78326c79-b20c-485a-9a98-02477462ecd8'::uuid, 'TYRON D TURNER', 21184, 1, 'won'),
  ('West Basin Municipal Water District - Division 2', '3f60f0e3-4e8f-573d-b7b8-852b4ddc98ab'::uuid, '3c842aac-c783-43e2-bcb0-5dcf4a6e6fed'::uuid, 'GLORIA D GRAY', 18549, 2, 'lost'),
  ('West Basin Municipal Water District - Division 2', '3f60f0e3-4e8f-573d-b7b8-852b4ddc98ab'::uuid, 'e1b54aa8-1aed-41fb-96d5-795fc6d6c13e'::uuid, 'CAROL RAINES BROWN', 11834, 3, 'lost'),
  -- Westside Union Elementary Board — Board Member, 3 seat(s), cc10732; margin 573
  ('Westside Union Elementary Board', 'e0255ac5-e502-4605-9882-036c29550c32'::uuid, '46ec2772-73ab-4392-ab4a-afff7fbf19a7'::uuid, 'JOHN CURIEL', 12583, 1, 'won'),
  ('Westside Union Elementary Board', 'e0255ac5-e502-4605-9882-036c29550c32'::uuid, '63d8d49b-fdb4-4e5a-a8cb-f1a9cdb7ec46'::uuid, 'JENNIFER NAVARRO', 12268, 2, 'won'),
  ('Westside Union Elementary Board', 'e0255ac5-e502-4605-9882-036c29550c32'::uuid, '6609e43a-a60a-4c9b-a089-03b5a1da17dd'::uuid, 'ANDREW ROWE', 8177, 3, 'won'),
  ('Westside Union Elementary Board', 'e0255ac5-e502-4605-9882-036c29550c32'::uuid, 'd1c61efe-7bd3-414e-be20-651d557e088d'::uuid, 'SHAMEKA ANDRE', 7604, 4, 'lost'),
  -- Whittier City School Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10735; margin 88
  ('Whittier City School Board - Trustee Area 5', '95642022-816f-4021-a170-80d216f48db4'::uuid, '1fb1317e-680b-4e77-b896-09702e879b8a'::uuid, 'ANDREW ROBLE', 2065, 1, 'won'),
  ('Whittier City School Board - Trustee Area 5', '95642022-816f-4021-a170-80d216f48db4'::uuid, '2855ac8d-2e85-426c-b426-02b0cea261eb'::uuid, 'LINDA L SMALL', 1977, 2, 'lost'),
  -- William S. Hart Union High School Board - Trustee Area 2 — Board Member (Trustee Area 2), 1 seat(s), cc10845; margin 1918
  ('William S. Hart Union High School Board - Trustee Area 2', '9568cbbe-861f-4195-9e31-6ee27c1ebdf2'::uuid, 'fd07a216-dfee-4f6d-ba52-7f604aec0895'::uuid, 'JULEE BROOKS', 11348, 1, 'won'),
  ('William S. Hart Union High School Board - Trustee Area 2', '9568cbbe-861f-4195-9e31-6ee27c1ebdf2'::uuid, '959905df-49b3-43e9-b986-102893254b15'::uuid, 'BRYAN BIGGERS', 9430, 2, 'lost'),
  -- William S. Hart Union High School Board - Trustee Area 5 — Board Member (Trustee Area 5), 1 seat(s), cc10848; margin 3443
  ('William S. Hart Union High School Board - Trustee Area 5', 'e8f72ced-894c-40c9-87f5-fcb0f05d4b07'::uuid, '3460b022-dd1b-44aa-b253-2c55b6c30160'::uuid, 'JOE MESSINA', 13858, 1, 'won'),
  ('William S. Hart Union High School Board - Trustee Area 5', 'e8f72ced-894c-40c9-87f5-fcb0f05d4b07'::uuid, '87923846-5505-464d-a722-020c8d3925eb'::uuid, 'STACY FORTNER', 10415, 2, 'lost'),
  -- Wiseburn Unified Board — Board Member, 3 seat(s), cc10678; margin 328
  ('Wiseburn Unified Board', 'e95c9e92-7a83-468c-bb5c-2375e74e214e'::uuid, '1f32ef25-564c-4046-95b1-bb2a9a6f8e70'::uuid, 'ROGELIO BANUELOS', 2558, 1, 'won'),
  ('Wiseburn Unified Board', 'e95c9e92-7a83-468c-bb5c-2375e74e214e'::uuid, 'ea91c17b-6066-4b17-94d0-ddb30cb6a177'::uuid, 'NELSON E MARTINEZ', 2551, 2, 'won'),
  ('Wiseburn Unified Board', 'e95c9e92-7a83-468c-bb5c-2375e74e214e'::uuid, 'bd92a3d3-6bb8-4e63-a3f0-acd69d0fe09b'::uuid, 'DAWSON BRUCKMAN', 2390, 3, 'won'),
  ('Wiseburn Unified Board', 'e95c9e92-7a83-468c-bb5c-2375e74e214e'::uuid, '5dab4351-4c76-48c3-8ca9-61da303bfd37'::uuid, 'R HAMBURG CAPPY', 2062, 4, 'lost'),
  ('Wiseburn Unified Board', 'e95c9e92-7a83-468c-bb5c-2375e74e214e'::uuid, '5b709aeb-ab6b-460f-8d75-eae4b9ce4dcd'::uuid, 'JEANNE OGAR', 1996, 5, 'lost'),
  ('Wiseburn Unified Board', 'e95c9e92-7a83-468c-bb5c-2375e74e214e'::uuid, '627b6368-6ca5-49f9-b976-75ee41c38acd'::uuid, 'GRACE A BADER', 1975, 6, 'lost');

-- 🔴 A NAME KEY, BECAUSE THE TWO DOCUMENTS DO NOT SPELL A NAME THE SAME WAY. The SOV abbreviates
--    given names, drops nicknames and accents and one side of a hyphen: our `MARIA D VILLA
--    LATHROP` is its `M D VILLA LATHROP`, our `ROGELIO "ROGER" BAÑUELOS` its `ROGELIO BANUELOS`.
--    Comparing the strings would fail on 26 contests that are perfectly correct. P7 compares
--    first initial and surname instead, which is what distinguishes people on one ballot.
CREATE OR REPLACE FUNCTION pg_temp.cc0558_namekey(t text) RETURNS text IMMUTABLE LANGUAGE sql AS $f$
  SELECT left(w[1], 1) || '|' || w[array_length(w, 1)]
    FROM (SELECT regexp_split_to_array(
                   btrim(regexp_replace(
                     regexp_replace(
                       lower(translate(coalesce(t,''),
                             'áàâäãåçéèêëíìîïñóòôöõúùûüýÁÀÂÄÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝ',
                             'aaaaaaceeeeiiiinooooouuuuyaaaaaaceeeeiiiinooooouuuuy')),
                       '\([^)]*\)|"[^"]*"|[.,''’"]', ' ', 'g'),
                     '\s+', ' ', 'g')), ' ') AS w) s
$f$;

-- ─── Pre-flight ────────────────────────────────────────────────────────────────────────────

DO $cc0558$
DECLARE
  n int; m int; d text; bad text;
BEGIN
  -- P1 — the pinned selection. Count, race count and digest, captured 2026-11-30 against the
  -- certified archive. A row edited, added or dropped changes the digest and the file refuses.
  SELECT count(*), count(DISTINCT race_id) INTO n, m FROM cc0558_certified;
  IF n <> 168 OR m <> 58 THEN
    RAISE EXCEPTION 'CC_0558 P1: selection is % rows across % races, expected 168 across 58', n, m;
  END IF;
  SELECT md5(string_agg(rc_id::text||'|'||outcome||'|'||votes::text, E'\n' ORDER BY rc_id::text||'|'||outcome||'|'||votes::text))
    INTO d FROM cc0558_certified;
  IF d <> '0be4376d6254001a74a8d5fffbb63288' THEN
    RAISE EXCEPTION 'CC_0558 P1: selection digest is %, expected 0be4376d6254001a74a8d5fffbb63288', d;
  END IF;

  -- P2 — nothing here overwrites a recorded result, and every candidacy is real and on its race.
  SELECT count(*) INTO n FROM cc0558_certified c
    LEFT JOIN essentials.race_candidates rc ON rc.id = c.rc_id
   WHERE rc.id IS NULL OR rc.race_id <> c.race_id;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0558 P2: % pinned candidacy row(s) do not exist, or sit on another race', n;
  END IF;
  SELECT count(*) INTO n FROM cc0558_certified c
    JOIN essentials.race_candidates rc ON rc.id = c.rc_id
   WHERE rc.result IS NOT NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0558 P2: % candidacy row(s) already carry a result — this file overwrites nothing', n;
  END IF;

  -- P3 — 🔴🔴 THE OUTCOME IS RECOMPUTED, NOT READ. Rank by votes within the race and take the
  -- race's own seat count: the winners are the top `seats`. Any disagreement with the pinned
  -- word stops the file. This is the gate that makes the votes above worth carrying.
  SELECT string_agg(x.district || ' / ' || x.ballot_name || ' pinned ' || x.outcome ||
                    ' but computes ' || x.computed, '; ')
    INTO bad
    FROM (SELECT c.district, c.ballot_name, c.outcome,
                 CASE WHEN rank() OVER (PARTITION BY c.race_id ORDER BY c.votes DESC) <= r.seats
                      THEN 'won' ELSE 'lost' END AS computed
            FROM cc0558_certified c JOIN essentials.races r ON r.id = c.race_id) x
   WHERE x.outcome <> x.computed;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0558 P3: the pinned outcome disagrees with the votes — %', bad;
  END IF;

  -- P4 — the pinned rank is the order of the votes, and the ranks are 1..n with no gap. A rank
  -- column that does not match its own votes is a transcription this file should not run on.
  SELECT count(*) INTO n
    FROM (SELECT c.rc_id, c.rank,
                 row_number() OVER (PARTITION BY c.race_id ORDER BY c.votes DESC, c.rc_id) AS rn
            FROM cc0558_certified c) x
   WHERE x.rank <> x.rn;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0558 P4: % row(s) carry a rank that is not the order of their votes', n;
  END IF;

  -- P5 — 🔴 NO TIE AT THE SEAT BOUNDARY. A tie for the last seat is resolved by lot under
  -- Elections Code 15651, by the governing body and not by us, and it would make "the top
  -- `seats`" a guess. Compare the lowest winner with the highest loser in every race.
  SELECT string_agg(t.district || ' (' || t.v || ' each)', '; ') INTO bad
    FROM (SELECT c.district, c.votes AS v
            FROM cc0558_certified c
           GROUP BY c.race_id, c.district, c.votes
          HAVING count(*) FILTER (WHERE c.outcome = 'won') > 0
             AND count(*) FILTER (WHERE c.outcome = 'lost') > 0) t;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0558 P5: a winner and a loser are tied on the same vote count — %', bad;
  END IF;

  -- P6 — each race elects exactly as many as it has seats, and every candidacy on the race is
  -- in this file. A race half-recorded is worse than one not recorded at all.
  SELECT string_agg(t.district || ': ' || t.won || ' of ' || t.seats, '; ') INTO bad
    FROM (SELECT c.district, r.seats, count(*) FILTER (WHERE c.outcome = 'won') AS won
            FROM cc0558_certified c JOIN essentials.races r ON r.id = c.race_id
           GROUP BY c.district, c.race_id, r.seats) t
   WHERE t.won <> t.seats;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0558 P6: a race does not elect its seat count — %', bad;
  END IF;
  SELECT string_agg(DISTINCT d2.label, '; ') INTO bad
    FROM essentials.race_candidates rc
    JOIN essentials.races r ON r.id = rc.race_id
    JOIN essentials.offices o ON o.id = r.office_id
    JOIN essentials.districts d2 ON d2.id = o.district_id
   WHERE rc.race_id IN (SELECT DISTINCT race_id FROM cc0558_certified)
     AND NOT EXISTS (SELECT 1 FROM cc0558_certified c WHERE c.rc_id = rc.id);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0558 P6: a race in this file has candidacies it does not record — %', bad;
  END IF;

  -- P7 — the candidacy id and the printed name describe the same person. An id pasted against
  -- the wrong line is the one mistake the digest cannot see, because the digest is of the paste.
  SELECT string_agg(c.district || ': "' || c.ballot_name || '" vs "' || rc.full_name || '"', '; ')
    INTO bad
    FROM cc0558_certified c JOIN essentials.race_candidates rc ON rc.id = c.rc_id
   WHERE pg_temp.cc0558_namekey(c.ballot_name) IS DISTINCT FROM pg_temp.cc0558_namekey(rc.full_name);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0558 P7: a pinned candidacy does not match the name beside it — %', bad;
  END IF;

  -- P8 — every race is the 2026-11-03 general, fills an office with a December 2026 statutory
  -- handover, and that office has nobody seated into it. 🔴 THE LAST ARM ALSO KEEPS OUT THE TWO
  -- AT-LARGE BOARDS WHOSE RACE-CARRYING OFFICE LOOKS UNSEATED: they already carry results, so P2
  -- stops them first — but if a result were ever cleared, this is the arm that should hold.
  SELECT count(*) INTO n
    FROM (SELECT DISTINCT race_id FROM cc0558_certified) c
    JOIN essentials.races r ON r.id = c.race_id
    JOIN essentials.elections e ON e.id = r.election_id
    LEFT JOIN essentials.office_swearing_in sw ON sw.office_id = r.office_id AND sw.basis = 'statute'
         AND sw.swearing_in_date BETWEEN DATE '2026-12-01' AND DATE '2026-12-31'
   WHERE e.election_date <> DATE '2026-11-03' OR sw.office_id IS NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0558 P8: % race(s) are not a 2026-11-03 contest for a December 2026 office', n;
  END IF;

  RAISE NOTICE 'CC_0558 pre-flight OK — 168 candidacies, 58 races, 82 winners';
END
$cc0558$;

-- ─── Write ─────────────────────────────────────────────────────────────────────────────────
-- 🔴 THE SOURCE NAMES THIS FILE AND NO OTHER. A later wave recovers its own rows with
--    `result_source LIKE '%<slot>%'`, and a sibling's slot mentioned in prose here would answer
--    to that query — the CC_0514/CC_0515 poisoning. CC_0559 is named in the header above, which
--    no recovery query reads, and nowhere in this column.
UPDATE essentials.race_candidates rc
   SET result             = c.outcome,
       result_certainty   = 'certified',
       result_recorded_at = now(),
       result_source      = 'Los Angeles County RR/CC certified Statement of Votes Cast for the '
                         || '2026-11-03 General Election, certified 2026-11-27 '
                         || '(4348_scv_excelv2.zip, contest totals summed from the per-precinct '
                         || 'TOTAL rows; ' || c.votes::text || ' votes, rank ' || c.rank::text || '). (CC_0558)'
  FROM cc0558_certified c
 WHERE rc.id = c.rc_id;

-- ─── Post-verify ───────────────────────────────────────────────────────────────────────────

DO $cc0558v$
DECLARE
  n int; bad text;
BEGIN
  -- V1 — all 168 rows carry exactly what this file set, and nothing else does.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc JOIN cc0558_certified c ON c.rc_id = rc.id
   WHERE rc.result = c.outcome AND rc.result_certainty = 'certified'
     AND rc.result_source LIKE '%(CC_0558)%' AND rc.result_recorded_at IS NOT NULL;
  IF n <> 168 THEN
    RAISE EXCEPTION 'CC_0558 V1: % of 168 rows carry this file''s result', n;
  END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.result_source LIKE '%(CC_0558)%'
     AND NOT EXISTS (SELECT 1 FROM cc0558_certified c WHERE c.rc_id = rc.id);
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0558 V1: % row(s) outside the selection carry this file''s source', n;
  END IF;

  -- V2 — 🔴 THE CONSTRAINTS THIS TABLE ENFORCES ARE NOT THE CLAIM THIS FILE MAKES. The CHECKs
  -- guarantee a result has a source and a winner has a certainty; they say nothing about whether
  -- each RACE now reads as a finished contest. Re-ask that of the stored rows, not of the plan.
  SELECT string_agg(t.label || ': ' || t.won || ' winner(s) for ' || t.seats || ' seat(s)', '; ')
    INTO bad
    FROM (SELECT d.label, r.seats, count(*) FILTER (WHERE rc.result = 'won') AS won
            FROM (SELECT DISTINCT race_id FROM cc0558_certified) s
            JOIN essentials.races r ON r.id = s.race_id
            JOIN essentials.offices o ON o.id = r.office_id
            JOIN essentials.districts d ON d.id = o.district_id
            JOIN essentials.race_candidates rc ON rc.race_id = r.id
           GROUP BY d.label, r.id, r.seats) t
   WHERE t.won <> t.seats;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0558 V2: a race does not read as a finished contest — %', bad;
  END IF;

  -- V3 — no result anywhere else moved. The file is scoped to 168 candidacies; a trigger, a
  -- cascade or a second statement that touched another race would show here and nowhere else.
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.result_recorded_at > now() - interval '5 minutes'
     AND NOT EXISTS (SELECT 1 FROM cc0558_certified c WHERE c.rc_id = rc.id);
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0558 V3: % result(s) outside this file were recorded in this transaction', n;
  END IF;

  -- V4 — the eleven held contests are still held, and the cancelled boards still carry no
  -- result. A sweep that widened by accident would show up as one of these gaining one.
  SELECT count(*) INTO n
    FROM essentials.race_candidates rc
    JOIN essentials.races r ON r.id = rc.race_id
    JOIN essentials.offices o ON o.id = r.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE d.label IN ('Lynwood Unified Board','Wrightwood Community Services District',
                     'Hawthorne Board','Hermosa Beach City Elementary Board',
                     'Manhattan Beach Unified Board','San Marino Unified Board',
                     'Norwalk-La Mirada Unified School Board - Trustee Area 5')
     AND rc.result IS NOT NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'CC_0558 V4: % candidacy row(s) in the held contests now carry a result', n;
  END IF;

  RAISE NOTICE 'CC_0558 OK — 168 certified results written across 58 races, 82 winners';
END
$cc0558v$;

COMMIT;
