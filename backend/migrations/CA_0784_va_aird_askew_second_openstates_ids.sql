-- CA_0784_va_aird_askew_second_openstates_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-22 (fossil-fuels Season 3
-- Stage 5, Virginia).
--
-- =============================================================================
-- CA_0784: second Open States person ids for two sitting Virginia legislators
-- =============================================================================
-- WHY: Open States holds each of these people twice, once per period of service. The map holds only the current record,
-- so their House votes of 2017-2021 reached nobody (link_check.py VA, 2026-12-22: 8 and 7 votes on this topic's bills).
-- Never by name alone: the Open States record's chamber and district equal the district on the legislature's own 2020
-- member page, and an official page of the sitting member states that earlier service. Pages read 2026-12-22, saved in
-- .planning/research/s3-prep-fossil-fuel-policy/stage5/va/pages/.
--
--   Lashrecse D. Aird (731049dd-…, Senator, District 13)
--     ocd-person/c2b58900-789c-4ec3-aff2-37a5eb6e54e3 "Lashrecse D. Aird" (House, District 63, 2017 to 2021).
--     lis.virginia.gov/cgi-bin/legp604.exe?201+mbr+H274: "Delegate Lashrecse D. Aird … House District 63".
--     apps.senate.virginia.gov/Senator/memberpage.php?id=S115: "Member of the House: 2016–2022; Member of the Senate: 2024-".
--     Both pages give P.O. Box 3943, Petersburg.
--   Alex Q. Askew (9e843c9d-…, Delegate, District 95)
--     ocd-person/e0cfd740-bdcc-4644-a93b-b7cbb6cbd027 "Alex Q. Askew" (House, District 85, 2020 to 2021).
--     lis.virginia.gov/cgi-bin/legp604.exe?201+mbr+H311: "Delegate Alex Q. Askew … House District 85".
--     history.house.virginia.gov/members/9987: "January 8, 2020 – January 12, 2022; January 10, 2024 - Present".
--
-- WHAT THIS DOES: inserts 2 rows (id_type 'openstates', match_method 'manual') beside the ids they hold already.
--   Overwrites nothing (OLD VALUES: none). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name and holds the current Open States id named here; each new
--   id is held by no one else. POST — both rows present, 'manual', tagged; exactly 2 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0784_va_aird_askew_second_openstates_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0784_rows (politician_id uuid, expect_name text, current_id text, id_value text, page text) ON COMMIT DROP;
INSERT INTO ca0784_rows VALUES
  ('731049dd-0a5b-44fb-a778-b637dded0a5b', 'Aird', 'ocd-person/448bfee3-3314-4608-8531-811fdf9d0c23', 'ocd-person/c2b58900-789c-4ec3-aff2-37a5eb6e54e3',
   'VA Open States record "Lashrecse D. Aird" (House 63) checked 2026-12-22 against lis.virginia.gov 201+mbr+H274 and https://apps.senate.virginia.gov/Senator/memberpage.php?id=S115 ("Member of the House: 2016–2022; Member of the Senate: 2024-")'),
  ('9e843c9d-bd2e-431f-969f-63372d0274ca', 'Askew', 'ocd-person/3a48fc34-a650-4fd5-acea-e703e2b8de90', 'ocd-person/e0cfd740-bdcc-4644-a93b-b7cbb6cbd027',
   'VA Open States record "Alex Q. Askew" (House 85) checked 2026-12-22 against lis.virginia.gov 201+mbr+H311 and https://history.house.virginia.gov/members/9987 ("January 8, 2020 – January 12, 2022; January 10, 2024 - Present")');

DO $$
DECLARE r record; v_name text; v_bad text;
BEGIN
  FOR r IN SELECT * FROM ca0784_rows LOOP
    SELECT full_name INTO v_name FROM essentials.politicians WHERE id = r.politician_id;
    IF v_name IS NULL OR v_name NOT LIKE '%' || r.expect_name || '%' THEN
      RAISE EXCEPTION 'CA_0784 PRE: politician % is %, expected %', r.politician_id, coalesce(v_name, 'missing'), r.expect_name;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.politician_id = r.politician_id AND m.id_type = 'openstates' AND m.id_value = r.current_id) THEN
      RAISE EXCEPTION 'CA_0784 PRE: % does not hold the current Open States id %', r.expect_name, r.current_id;
    END IF;
  END LOOP;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m JOIN ca0784_rows c ON c.id_value = m.id_value
   WHERE m.id_type = 'openstates'
     AND NOT (m.politician_id = c.politician_id AND m.match_method = 'manual' AND m.source LIKE '%(CA_0784)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0784 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT politician_id, 'openstates', id_value, 'manual',
       'manual: ' || page || '; fossil-fuels Season 3 Stage 5, Virginia (CA_0784)', now()
  FROM ca0784_rows
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m JOIN ca0784_rows c
      ON c.politician_id = m.politician_id AND c.id_value = m.id_value
   WHERE m.id_type = 'openstates' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0784)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0784 POST: % of 2 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0784)';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0784 POST: % map rows carry the CA_0784 tag, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0784 OK: Aird and Askew hold their earlier Open States ids (manual)';
END $$;

COMMIT;
