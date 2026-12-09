-- CA_0660_mi_former_legislators_openstates_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x MI follow-ups
-- item 2 and 9x MI people leads, combined follow-ups run, worker B4).
--
-- =============================================================================
-- CA_0660: trusted ids for five former Michigan legislators whose current offices we hold — Open States + LegiScan for Cara
-- Clemente, Alex Garza (Wayne County commissioners) and Marshall Bullock (State Board of Education); LegiScan only for U.S.
-- Reps. Tom Barrett and Shri Thanedar (their Open States ids are CA_0636's)
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). The MI Open States load (CA_0636) skipped Clemente, Garza and Bullock
-- as not held, and the MI LegiScan supplement from disk (disk-gaps W4, PR #2050) skipped all five (people-skipped.tsv: no
-- trusted `legiscan` row). One migration gives the missing ids (CA_0524 / CA_0651 / CA_0656 pattern: seat history + official
-- page). A name match alone is never a link (ADR 0009). No other person of these family names is in the MI 2017-2022 LegiScan
-- datasets (checked 2026-12-08).
--
-- PROOF (fetched 2026-12-08; copies with sha256 in .planning/research/bill-history/followups/mi/pages/INDEX.txt and, for the
-- two house.gov pages, .planning/research/bill-history/4-mi/pages/):
--   - Cara A. Clemente (76ebc099, Wayne County Commission District 4 from 2023-01-01). Open States d46536ed "Cara Clemente":
--     House post 14 to 2023-01-01. LegiScan 19212 "Cara Clemente", Rep HD-014 (MI-1414, MI-1638, MI-1808 on disk). Wayne County's
--     page (https://www.waynecountymi.gov/Government/Elected-Officials/Commission/Commissioners/Cara-Clemente-Dist-4): "In 2016,
--     she was elected to the Michigan House of Representatives serving the cities of Lincoln Park, Melvindale, Riverview and
--     Wyandotte." (House District 14.) Not Paul Clemente (Open States 3ac1c06d, House 14 2011-2016; not linked).
--   - Alex Garza (252d2e2f, Wayne County Commission District 14 from 2024-01-04). Open States c1fbcc41 "Alex Garza": House post
--     12 to 2023-01-01. LegiScan 20650 "Alex Garza", Rep HD-012 (MI-1638, MI-1808). Wayne County's page (.../Alex-Garza-Dist-14):
--     "Garza served as State Representative from 2019 - 2023 ... during his four years serving in the Michigan House".
--   - Marshall Bullock (91d88b2d, Michigan State Board of Education). Open States c51c86a6 "Marshall Bullock": Senate post 4 to
--     2023-01-01. LegiScan 21164 "Marshall Bullock", Sen SD-004 (MI-1638, MI-1808). Michigan Department of Education's board page
--     (https://www.michigan.gov/mde/about-us/state-board/meet-the-board/marshall-bullock): "Since 2018, Marshall Bullock II has
--     served as the State Senator for Michigan's District 4."
--   - Tom Barrett (68cb7b25, U.S. Representative MI-7). LegiScan 17015 "Tom Barrett", Rep (2017-2018), Sen SD-024 (2019-2022) =
--     CA_0636's Open States 2d317d99 (House 71, Senate 24); https://barrett.house.gov/about: "served 4 years in the Michigan House
--     and 4 years in the Michigan Senate". 🔴 Not the Indiana coroner Tom Barrett (835508f4).
--   - Shri Thanedar (32d35023, U.S. Representative MI-13). LegiScan 22479 "Shri Thanedar", Rep HD-003 (MI-1808) = CA_0636's Open
--     States ffe4eaf5 (House 3, to 2023-01-01); https://thanedar.house.gov/about: "served in the Michigan House of Representatives".
--
-- WHAT THIS DOES: inserts 8 rows (match_method 'manual', source names the pages). Overwrites nothing (OLD VALUES: none).
-- Idempotent: a re-run writes 0 rows and the gate passes. Rollback: DELETE the rows whose source ends '(CA_0660)'.
--
-- GATE: PRE — each uuid is the named person; no id is linked to someone else; no person holds an id of the same type this file
-- does not name; Barrett and Thanedar hold CA_0636's Open States rows; each person holds the named office in office_terms.
-- POST — all 8 rows trusted ('manual', tagged).
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0660_mi_former_legislators_openstates_legiscan_ids.sql

BEGIN;

CREATE TEMP TABLE ca0660_rows (pid uuid, full_name text, seat text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0660_rows VALUES
  ('76ebc099-a902-4be2-bb20-6edd6257dd36', 'Cara A. Clemente', 'Wayne County Commission District 4', 'openstates', 'ocd-person/d46536ed-a5bf-4785-bc31-cd8689d53b13', 'manual: MI Open States record "Cara Clemente" (House post 14 to 2023-01-01) and LegiScan 19212 "Cara Clemente" (Rep HD-014, MI 2017-2022 datasets on disk) = Wayne County commissioner page (https://www.waynecountymi.gov/Government/Elected-Officials/Commission/Commissioners/Cara-Clemente-Dist-4): "In 2016, she was elected to the Michigan House of Representatives serving the cities of Lincoln Park, Melvindale, Riverview and Wyandotte" (read 2026-12-08) (CA_0660)'),
  ('76ebc099-a902-4be2-bb20-6edd6257dd36', 'Cara A. Clemente', 'Wayne County Commission District 4', 'legiscan', '19212', 'manual: LegiScan 19212 "Cara Clemente" (Rep HD-014, MI 2017-2022 datasets on disk) and Open States d46536ed (House post 14 to 2023-01-01) = Wayne County commissioner page (https://www.waynecountymi.gov/Government/Elected-Officials/Commission/Commissioners/Cara-Clemente-Dist-4): "In 2016, she was elected to the Michigan House of Representatives serving the cities of Lincoln Park, Melvindale, Riverview and Wyandotte" (read 2026-12-08) (CA_0660)'),
  ('252d2e2f-95aa-4f01-9c62-c2090cbe4f7f', 'Alex Garza', 'Wayne County Commission District 14', 'openstates', 'ocd-person/c1fbcc41-6780-4901-bb56-6fb58a9867d4', 'manual: MI Open States record "Alex Garza" (House post 12 to 2023-01-01) and LegiScan 20650 "Alex Garza" (Rep HD-012, MI 2019-2022 datasets on disk) = Wayne County commissioner page (https://www.waynecountymi.gov/Government/Elected-Officials/Commission/Commissioners/Alex-Garza-Dist-14): "Garza served as State Representative from 2019 - 2023" (read 2026-12-08) (CA_0660)'),
  ('252d2e2f-95aa-4f01-9c62-c2090cbe4f7f', 'Alex Garza', 'Wayne County Commission District 14', 'legiscan', '20650', 'manual: LegiScan 20650 "Alex Garza" (Rep HD-012, MI 2019-2022 datasets on disk) and Open States c1fbcc41 (House post 12 to 2023-01-01) = Wayne County commissioner page (https://www.waynecountymi.gov/Government/Elected-Officials/Commission/Commissioners/Alex-Garza-Dist-14): "Garza served as State Representative from 2019 - 2023" (read 2026-12-08) (CA_0660)'),
  ('91d88b2d-778a-4ca2-bd2e-fd35c5486134', 'Marshall Bullock', 'Michigan State Board of Education', 'openstates', 'ocd-person/c51c86a6-d4f6-42f3-8c18-5076a28f912a', 'manual: MI Open States record "Marshall Bullock" (Senate post 4 to 2023-01-01) and LegiScan 21164 "Marshall Bullock" (Sen SD-004, MI 2019-2022 datasets on disk) = Michigan Department of Education board page (https://www.michigan.gov/mde/about-us/state-board/meet-the-board/marshall-bullock): "Since 2018, Marshall Bullock II has served as the State Senator for Michigan''s District 4" (read 2026-12-08) (CA_0660)'),
  ('91d88b2d-778a-4ca2-bd2e-fd35c5486134', 'Marshall Bullock', 'Michigan State Board of Education', 'legiscan', '21164', 'manual: LegiScan 21164 "Marshall Bullock" (Sen SD-004, MI 2019-2022 datasets on disk) and Open States c51c86a6 (Senate post 4 to 2023-01-01) = Michigan Department of Education board page (https://www.michigan.gov/mde/about-us/state-board/meet-the-board/marshall-bullock): "Since 2018, Marshall Bullock II has served as the State Senator for Michigan''s District 4" (read 2026-12-08) (CA_0660)'),
  ('68cb7b25-384b-4c56-9730-d661996060d7', 'Tom Barrett', 'Congressional District 7', 'legiscan', '17015', 'manual: LegiScan 17015 "Tom Barrett" (Rep 2017-2018, Sen SD-024 2019-2022, MI datasets on disk) = Open States 2d317d99 (House 71, Senate 24; CA_0636), checked 2026-12-08 against https://barrett.house.gov/about ("served 4 years in the Michigan House and 4 years in the Michigan Senate") (CA_0660)'),
  ('32d35023-d9b4-4035-a73f-63433dbc9910', 'Shri Thanedar', 'Congressional District 13', 'legiscan', '22479', 'manual: LegiScan 22479 "Shri Thanedar" (Rep HD-003, MI 2021-2022 dataset on disk) = Open States ffe4eaf5 (House 3, to 2023-01-01; CA_0636), checked 2026-12-08 against https://thanedar.house.gov/about ("served in the Michigan House of Representatives") (CA_0660)');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT string_agg(DISTINCT r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0660_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0660 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0660_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0660 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_type || ' ' || m.id_value, ', ') INTO v_bad
    FROM (SELECT DISTINCT pid, full_name, id_type FROM ca0660_rows) r
    JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = r.id_type
   WHERE NOT EXISTS (SELECT 1 FROM ca0660_rows x WHERE x.pid = r.pid AND x.id_type = m.id_type AND x.id_value = m.id_value);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0660 PRE: person already holds an id this file does not name: %', v_bad; END IF;

  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0636)%'
     AND ((politician_id = '68cb7b25-384b-4c56-9730-d661996060d7' AND id_value = 'ocd-person/2d317d99-b105-455c-b5f3-8210c4f655b4')
       OR (politician_id = '32d35023-d9b4-4035-a73f-63433dbc9910' AND id_value = 'ocd-person/ffe4eaf5-14a5-4b51-ac63-3dbd271f86db'));
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0660 PRE: % of the 2 CA_0636 Open States rows (Barrett, Thanedar) present', v_n; END IF;

  SELECT string_agg(DISTINCT r.full_name || ' (' || r.seat || ')', ', ') INTO v_bad FROM ca0660_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
                       JOIN essentials.districts d ON d.id = o.district_id
                      WHERE t.politician_id = r.pid AND d.label = r.seat);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0660 PRE: no term in the named office: %', v_bad; END IF;

  SELECT string_agg(m.id_value || ' ' || m.match_method, ', ') INTO v_bad
    FROM ca0660_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.match_method <> 'manual';
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0660 PRE: an existing row this file does not expect: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0660_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0660_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual' AND m.source LIKE '%(CA_0660)';
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0660 POST: % of 8 rows trusted', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0660)';
  IF v_n <> 8 THEN RAISE EXCEPTION 'CA_0660 POST: % map rows carry the CA_0660 tag, expected 8', v_n; END IF;
  RAISE NOTICE 'CA_0660 OK: 8 Open States and LegiScan ids trusted for 5 former Michigan legislators';
END $$;

COMMIT;
