BEGIN;

-- =============================================================================
-- CA_0721: MI legislative_service, date 51 span starts the record left unknown (bill-history 4x MI follow-ups item 5)
-- =============================================================================
-- Created 2026-12-10 with Chris Andrews (follow-ups run 3, worker B4). Steward slot CA_0721.
-- Why: CA_0489 loaded 53 closed spans of sitting MI members with service_start NULL (Open States gave no start).
--   target-years.tsv counts them as 'some_span_unknown'. The legislature's own member list for each two-year session
--   (www.legislature.mi.gov/Legislature/Legislators?session=Y-Y+1, Legislative Service Bureau) seats each member by
--   chamber and district; CA_0489's check file (backend/data/legislative-service/2026-12-05-MI-check.json, page_raw)
--   holds the cards it joined. Start = 1 January of the first session of the unbroken run of lists that seat the member
--   in the span's chamber AND district, ending in the session that holds the span's end. Precision 'year' (a list names
--   a session, not a day). The start session's list was re-read 2026-12-10 (sha256 in
--   .planning/research/bill-history/followups/mi/fu3-b4/item5/lists/INDEX.txt): a span is left out when another member
--   sat in that chamber and district in the start session (a mid-term start: the year is not known from the list).
-- Overwrites only NULL starts. OLD VALUES (every row below): service_start NULL, start_precision 'unknown'.
-- Rows dated: 51. Left unknown (2):
--   Sarah Anthony lower 68: mid-term start, another member's card in the 2017-2018 list
--   Cynthia Neeley lower 34: mid-term start, another member's card in the 2019-2020 list
-- Two runs read by hand: Mark E. Huizenga (House 74) and Douglas Wozniak (House 36) left the House in 2021 (their
--   2021-2022 cards are starred, no district); the 2019-2020 list seats them in the district and 2017-2018 does not: 2019.
--
-- ROLLBACK: UPDATE essentials.legislative_service SET service_start = NULL, start_precision = 'unknown',
--   source = split_part(source, ' | start dated', 1) WHERE state_usps = 'MI' AND source LIKE '% | CA_0721';
-- STATUS: APPLIED 2026-12-10 (follow-ups run 3, worker B4): 51 rows updated, post-verify passed.
-- =============================================================================

CREATE TEMP TABLE ca_0721_rows (politician_id uuid, chamber text, district_label text, service_end date, new_start date, list_session text) ON COMMIT DROP;
INSERT INTO ca_0721_rows VALUES
  ('be36fee6-f81b-4e61-953c-0e89f9718bb4'::uuid, 'lower', '17', '2023-01-01'::date, '2017-01-01'::date, '2017-2018'),  -- Joseph N. Bellino Jr.
  ('3aa4dba3-51f6-4e54-b329-777472d34d4c'::uuid, 'upper', '14', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Ruth A. Johnson
  ('e2ebfe4d-f326-453b-9725-ead8244839cb'::uuid, 'lower', '81', '2018-12-31'::date, '2013-01-01'::date, '2013-2014'),  -- Dan Lauwers
  ('eda2337e-010a-4271-8898-91566d2c52ae'::uuid, 'lower', '23', '2023-01-01'::date, '2017-01-01'::date, '2017-2018'),  -- Darrin Camilleri
  ('9f12fc5f-4827-443d-95da-80c66ca11ebf'::uuid, 'lower', '49', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- John Cherry
  ('d0e04fa1-05ee-49e8-a0c6-0d6f77789735'::uuid, 'upper', '7', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Dayna Polehanki
  ('75af1cd9-5037-4ce6-b03a-9ba068f40afd'::uuid, 'lower', '69', '2018-12-31'::date, '2013-01-01'::date, '2013-2014'),  -- Sam Singh
  ('aec7ae44-e7a3-4e02-9d94-e7ba5a562b32'::uuid, 'lower', '10', '2023-01-01'::date, '2021-01-01'::date, '2021-2022'),  -- Mary Cavanagh
  ('9d538855-3510-40ab-a48f-328d9c9bdba4'::uuid, 'lower', '76', '2018-12-31'::date, '2013-01-01'::date, '2013-2014'),  -- Winnie Brinks
  ('3bdf2b9e-7512-4cc6-93f5-252078fae92c'::uuid, 'upper', '13', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Mallory McMorrow
  ('22e06b6c-20a7-4289-ad07-984968ae34fe'::uuid, 'lower', '42', '2018-12-31'::date, '2015-01-01'::date, '2015-2016'),  -- Lana Theis
  ('44808453-d7f5-48d9-abb9-6ce42ec7d1ed'::uuid, 'lower', '99', '2023-01-01'::date, '2017-01-01'::date, '2017-2018'),  -- Roger Hauck
  ('8cbcbae5-10d4-4d09-98fb-c321b5a98074'::uuid, 'upper', '9', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Paul Wojno
  ('cf6f5937-81d9-4962-af3a-b8c00518f677'::uuid, 'lower', '18', '2023-01-01'::date, '2017-01-01'::date, '2017-2018'),  -- Kevin Hertel
  ('263a3e60-33d9-40c8-8e2c-af8189584f31'::uuid, 'lower', '86', '2023-01-01'::date, '2017-01-01'::date, '2017-2018'),  -- Thomas A. Albert
  ('eb205f75-40bb-4026-bd2f-6dbd6e7fb1e0'::uuid, 'upper', '12', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Rosemary Bayer
  ('01b896ff-57bb-42df-b137-0301d7abf063'::uuid, 'lower', '74', '2021-11-10'::date, '2019-01-01'::date, '2019-2020'),  -- Mark E. Huizenga
  ('462fbada-42af-4bf0-8562-cb618e8752d1'::uuid, 'lower', '107', '2023-01-01'::date, '2021-01-01'::date, '2021-2022'),  -- John Damoose
  ('b4cfa0d6-7b42-4ab2-bf54-a7b29c2b6ce0'::uuid, 'lower', '21', '2023-01-01'::date, '2021-01-01'::date, '2021-2022'),  -- Ranjeev Puri
  ('60a1cd0b-9c8b-4c64-beec-4c759732937a'::uuid, 'lower', '91', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Greg VanWoerkom
  ('d82902f9-7f42-4267-9106-6c27c7f16400'::uuid, 'lower', '13', '2022-12-31'::date, '2021-01-01'::date, '2021-2022'),  -- Tullio Liberati
  ('e4a2328c-875a-467f-856c-1b7404cc1f6b'::uuid, 'lower', '8', '2023-01-01'::date, '2021-01-01'::date, '2021-2022'),  -- Stephanie Young
  ('ac927a07-e1b5-44af-8b41-bc148ae3232a'::uuid, 'lower', '19', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Laurie Pohutsky
  ('f54d43d3-ac9d-4563-a13c-8723f11918ef'::uuid, 'lower', '37', '2022-12-31'::date, '2021-01-01'::date, '2021-2022'),  -- Samantha Steckloff
  ('27de0fdf-0563-4b96-8cfc-a8191ec946c8'::uuid, 'lower', '38', '2023-01-01'::date, '2021-01-01'::date, '2021-2022'),  -- Kelly Breen
  ('eb5bada0-58ea-4eaf-90f4-af16bee160f3'::uuid, 'lower', '59', '2022-12-31'::date, '2021-01-01'::date, '2021-2022'),  -- Steve Carra
  ('0444c4ff-1fde-4be2-92d4-81f843ab8499'::uuid, 'lower', '63', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Matt Hall
  ('c0be6d9e-5e15-4420-bf5e-3cfee27e762d'::uuid, 'lower', '60', '2023-01-01'::date, '2021-01-01'::date, '2021-2022'),  -- Julie Rogers
  ('ead3d0f1-4f21-478a-835e-d2118eb5b0c5'::uuid, 'lower', '78', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Brad Paquette
  ('9df57613-7ed6-4ba2-a48b-72a245db76f1'::uuid, 'lower', '48', '2023-01-01'::date, '2021-01-01'::date, '2021-2022'),  -- David Martin
  ('8e9f0622-a662-4463-a391-4b1219f138d5'::uuid, 'lower', '9', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Karen Whitsett
  ('991c43eb-49f2-483c-b48c-bb8905c792b7'::uuid, 'lower', '69', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Julie Brixie
  ('44215a1e-cb8f-41ae-8953-596868c36007'::uuid, 'lower', '65', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Sarah Lightner
  ('6948fdf1-6f1d-4a7c-bd94-5a8d3045a968'::uuid, 'lower', '45', '2022-12-31'::date, '2021-01-01'::date, '2021-2022'),  -- Mark Tisdel
  ('e144a205-5a4c-462c-bdda-0ecaddb294d7'::uuid, 'lower', '29', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Brenda Carter
  ('a7a31331-5804-4826-9565-a44422d5858e'::uuid, 'lower', '20', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Matt Koleszar
  ('0e4703a3-26b9-4540-ab93-8465d3f3dcb9'::uuid, 'lower', '42', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Ann Bollin
  ('881e36c7-fb6a-4f67-b64c-1ed6a1182764'::uuid, 'lower', '44', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Matt Maddock
  ('00509f90-abfc-4d6f-9d7b-8bc4610a97ca'::uuid, 'lower', '36', '2021-11-10'::date, '2019-01-01'::date, '2019-2020'),  -- Douglas Wozniak
  ('8a6e0f99-acde-4ce1-a15a-cef54b7d8ad9'::uuid, 'lower', '84', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Phil Green
  ('e40b492e-dc22-4150-9c07-6966e01f41a6'::uuid, 'lower', '101', '2018-12-31'::date, '2017-01-01'::date, '2017-2018'),  -- Curtis VanderWall
  ('4c6510a9-13a1-4d35-89cf-0742e63c6f80'::uuid, 'lower', '67', '2023-01-01'::date, '2019-01-01'::date, '2019-2020'),  -- Kara Hope
  ('288171b4-e6cc-4e18-8552-6296a316cae2'::uuid, 'lower', '71', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Angela Witwer
  ('375d5ba4-ab2a-4f1c-9d66-8c2349f517bc'::uuid, 'lower', '90', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Bradley Slagh
  ('72685d75-dea5-4df3-9875-ed4d5588948c'::uuid, 'lower', '88', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Luke Meerman
  ('c5b078e8-2f19-4e15-a0ef-29a35d1ac6d3'::uuid, 'lower', '27', '2023-01-01'::date, '2021-01-01'::date, '2021-2022'),  -- Regina Weiss
  ('66a16423-ffc7-4feb-8fe8-b95f849b082d'::uuid, 'lower', '2', '2022-12-31'::date, '2019-01-01'::date, '2019-2020'),  -- Joseph Tate
  ('882bae87-162c-4a3e-a47a-cb8d21d2b13b'::uuid, 'lower', '73', '2022-12-31'::date, '2021-01-01'::date, '2021-2022'),  -- Bryan Posthumus
  ('2cf979ee-d18c-446d-addd-7e2233b390c1'::uuid, 'lower', '70', '2022-12-31'::date, '2021-01-01'::date, '2021-2022'),  -- Pat Outman
  ('e94fcd30-a72c-4d32-adbd-5d1de4ff993d'::uuid, 'lower', '94', '2018-12-31'::date, '2013-01-01'::date, '2013-2014'),  -- Tim Kelly
  ('cd8587a0-718b-4e9d-b4e1-f409884fa59f'::uuid, 'lower', '95', '2023-01-01'::date, '2021-01-01'::date, '2021-2022');  -- Amos O'Neal

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.legislative_service ls JOIN ca_0721_rows r
    ON ls.politician_id = r.politician_id AND ls.state_usps = 'MI' AND ls.chamber = r.chamber
   AND ls.district_label = r.district_label AND ls.service_end = r.service_end
   AND ls.service_start IS NULL AND ls.start_precision = 'unknown';
  IF n <> 51 THEN RAISE EXCEPTION 'CA_0721: expected 51 unknown-start MI spans, found %', n; END IF;
END $$;

UPDATE essentials.legislative_service ls
   SET service_start = r.new_start, start_precision = 'year',
       source = ls.source || ' | start dated from https://www.legislature.mi.gov/Legislature/Legislators?session=' || r.list_session
                || ' (first list of the unbroken run in this chamber and district), read 2026-12-10 | CA_0721'
  FROM ca_0721_rows r
 WHERE ls.politician_id = r.politician_id AND ls.state_usps = 'MI' AND ls.chamber = r.chamber
   AND ls.district_label = r.district_label AND ls.service_end = r.service_end AND ls.service_start IS NULL;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.legislative_service WHERE state_usps = 'MI' AND source LIKE '% | CA_0721';
  IF n <> 51 THEN RAISE EXCEPTION 'CA_0721: read-back % rows, expected 51', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_service WHERE state_usps = 'MI' AND service_start IS NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0721: % MI spans still unknown, expected 2', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_service WHERE state_usps = 'MI' AND service_end IS NOT NULL AND service_start > service_end;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0721: % MI spans start after they end', n; END IF;
END $$;

COMMIT;
