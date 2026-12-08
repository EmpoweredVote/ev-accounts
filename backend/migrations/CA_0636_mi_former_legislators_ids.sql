-- CA_0636_mi_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x MI, p4 run W7).
--
-- =============================================================================
-- CA_0636: manual Open States person ids for two former Michigan legislators who now sit in the U.S. House
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The MI backfill (Open States 2017-2022,
-- bill-history 4.x MI) skips former members we do not hold. These two hold an office we track, and their office's own
-- page states their legislative service. Never by name alone: each row names the page read (saved with sha256 in
-- .planning/research/bill-history/4-mi/pages/).
--
--   Tom Barrett (68cb7b25-384b-4c56-9730-d661996060d7, U.S. Representative MI-7, bioguide B001321)
--     Open States ocd-person/2d317d99-b105-455c-b5f3-8210c4f655b4 "Tom Barrett" (House 71 to 2018-12-31, Senate 24 to 2023-01-01).
--     https://barrett.house.gov/about (read 2026-12-08): "He ran for the Michigan Legislature, where he served 4 years in the
--     Michigan House and 4 years in the Michigan Senate." 2,028 votes, 237 sponsorships in 2017-2020 (dry run).
--     🔴 A namesake "Tom Barrett" (835508f4, a county coroner) is NOT this person; the row names the U.S. Representative's id.
--   Shri Thanedar (32d35023-d9b4-4035-a73f-63433dbc9910, U.S. Representative MI-13, bioguide T000488)
--     Open States ocd-person/ffe4eaf5-14a5-4b51-ac63-3dbd271f86db "Shri Thanedar" (House 3, to 2023-01-01).
--     https://thanedar.house.gov/about (read 2026-12-08): "Prior to being elected to Congress in 2022, Congressman Thanedar
--     served in the Michigan House of Representatives." 1,117 votes, 550 sponsorships in 2021-2022 (dry run).
--   Not linked here (county or board pages not read): Cara Clemente, Alex Garza (county commissioners), Marshall Bullock
--   (State Board of Education). Follow-up 4x-mi-followups.
--   Neither holds an Open States id today, and neither id is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 2 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and office; each id is held by no one (or by this file on a re-run).
--   POST — the 2 rows present, 'manual', tagged; exactly 2 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0636_mi_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.office_current_holder och ON och.politician_id = p.id
    JOIN essentials.offices o ON o.id = och.office_id WHERE p.id = '68cb7b25-384b-4c56-9730-d661996060d7' AND o.title = 'U.S. Representative';
  IF v_name IS NULL OR v_name NOT LIKE '%Barrett%' THEN RAISE EXCEPTION 'CA_0636 PRE: politician 68cb7b25 is %, expected U.S. Rep. Tom Barrett', coalesce(v_name, 'missing'); END IF;
  SELECT p.full_name INTO v_name FROM essentials.politicians p JOIN essentials.office_current_holder och ON och.politician_id = p.id
    JOIN essentials.offices o ON o.id = och.office_id WHERE p.id = '32d35023-d9b4-4035-a73f-63433dbc9910' AND o.title = 'U.S. Representative';
  IF v_name IS NULL OR v_name NOT LIKE '%Thanedar%' THEN RAISE EXCEPTION 'CA_0636 PRE: politician 32d35023 is %, expected U.S. Rep. Shri Thanedar', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/2d317d99-b105-455c-b5f3-8210c4f655b4', 'ocd-person/ffe4eaf5-14a5-4b51-ac63-3dbd271f86db')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0636)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0636 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('68cb7b25-384b-4c56-9730-d661996060d7', 'openstates', 'ocd-person/2d317d99-b105-455c-b5f3-8210c4f655b4', 'manual',
   'manual: MI Open States record "Tom Barrett" (House 71, Senate 24) checked 2026-12-08 against https://barrett.house.gov/about ("he served 4 years in the Michigan House and 4 years in the Michigan Senate"); bill-history 4.x MI (CA_0636)',
   now()),
  ('32d35023-d9b4-4035-a73f-63433dbc9910', 'openstates', 'ocd-person/ffe4eaf5-14a5-4b51-ac63-3dbd271f86db', 'manual',
   'manual: MI Open States record "Shri Thanedar" (House 3) checked 2026-12-08 against https://thanedar.house.gov/about ("Congressman Thanedar served in the Michigan House of Representatives"); bill-history 4.x MI (CA_0636)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0636)'
     AND ((politician_id = '68cb7b25-384b-4c56-9730-d661996060d7' AND id_value = 'ocd-person/2d317d99-b105-455c-b5f3-8210c4f655b4')
       OR (politician_id = '32d35023-d9b4-4035-a73f-63433dbc9910' AND id_value = 'ocd-person/ffe4eaf5-14a5-4b51-ac63-3dbd271f86db'));
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0636 POST: % of 2 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0636)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0636 POST: % map rows carry the CA_0636 tag, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0636 OK: Barrett and Thanedar hold their Open States ids (manual)';
END $$;

COMMIT;
