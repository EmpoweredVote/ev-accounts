-- CA_0785_va_carroll_foy_second_openstates_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-22 (fossil-fuels Season 3
-- Stage 5, Virginia).
--
-- =============================================================================
-- CA_0785: second Open States person id for a sitting Virginia senator
-- =============================================================================
-- WHY: as CA_0784, for the third person it applies to. Open States holds the House service as a separate person, so
-- the sponsorships of HB 77 and HB 714 (2020) reached nobody.
--
--   Jennifer D. Carroll Foy (b3c03be3-…, Senator, District 33)
--     ocd-person/564d4b9e-6396-4cc1-92fc-1a92c5961533 "Jennifer Carroll Foy" (House, District 2).
--     lis.virginia.gov/cgi-bin/legp604.exe?201+mbr+H292: "Delegate Jennifer Carroll Foy … House District 2".
--     apps.senate.virginia.gov/Senator/memberpage.php?id=S117: "Member of the House: 2018–2020; Member of the Senate: 2024-".
--     Pages read 2026-12-22, saved in .planning/research/s3-prep-fossil-fuel-policy/stage5/va/pages/.
--
-- WHAT THIS DOES: inserts 1 row (id_type 'openstates', match_method 'manual') beside the ids already held.
--   Overwrites nothing (OLD VALUES: none). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: as CA_0784, for 1 row.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0785_va_carroll_foy_second_openstates_id.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0785_rows (politician_id uuid, expect_name text, current_id text, id_value text, page text) ON COMMIT DROP;
INSERT INTO ca0785_rows VALUES
  ('b3c03be3-ae7a-4393-a99b-80b63fea74d0', 'Foy', 'ocd-person/32dae8e8-9901-4705-b012-f8ce186f8403', 'ocd-person/564d4b9e-6396-4cc1-92fc-1a92c5961533',
   'VA Open States record "Jennifer Carroll Foy" (House 2) checked 2026-12-22 against lis.virginia.gov 201+mbr+H292 and https://apps.senate.virginia.gov/Senator/memberpage.php?id=S117 ("Member of the House: 2018–2020; Member of the Senate: 2024-")');

DO $$
DECLARE r record; v_name text; v_bad text;
BEGIN
  FOR r IN SELECT * FROM ca0785_rows LOOP
    SELECT full_name INTO v_name FROM essentials.politicians WHERE id = r.politician_id;
    IF v_name IS NULL OR v_name NOT LIKE '%' || r.expect_name || '%' THEN
      RAISE EXCEPTION 'CA_0785 PRE: politician % is %, expected %', r.politician_id, coalesce(v_name, 'missing'), r.expect_name;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                    WHERE m.politician_id = r.politician_id AND m.id_type = 'openstates' AND m.id_value = r.current_id) THEN
      RAISE EXCEPTION 'CA_0785 PRE: % does not hold the current Open States id %', r.expect_name, r.current_id;
    END IF;
  END LOOP;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m JOIN ca0785_rows c ON c.id_value = m.id_value
   WHERE m.id_type = 'openstates'
     AND NOT (m.politician_id = c.politician_id AND m.match_method = 'manual' AND m.source LIKE '%(CA_0785)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0785 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT politician_id, 'openstates', id_value, 'manual',
       'manual: ' || page || '; fossil-fuels Season 3 Stage 5, Virginia (CA_0785)', now()
  FROM ca0785_rows
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m JOIN ca0785_rows c
      ON c.politician_id = m.politician_id AND c.id_value = m.id_value
   WHERE m.id_type = 'openstates' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0785)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0785 POST: % of 1 row present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0785)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0785 POST: % map rows carry the CA_0785 tag, expected 1', v_n; END IF;
  RAISE NOTICE 'CA_0785 OK: Carroll Foy holds the earlier Open States id (manual)';
END $$;

COMMIT;
