-- CA_0632_ga_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x GA, p4 run W5).
--
-- =============================================================================
-- CA_0632: manual Open States person ids for three former Georgia legislators who now hold a statewide office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The GA backfill (Open States 2017-2022,
-- bill-history 4.x GA) skips former members we do not hold. These three hold an office we track, and their office's own
-- page states their legislative service. Never by name alone: each row names the page read (saved in
-- .planning/research/bill-history/4-ga/pages/).
--
--   Tyler Harper (3ce6826c-234b-4335-958a-f6c44232c487, Commissioner of Agriculture)
--     Open States ocd-person/393d3590-c044-4aef-a07a-437e9eca6632 "Tyler Harper" (Senate 7, to 2023-01-09).
--     https://agr.georgia.gov/commissioner-tyler-harper (read 2026-12-08): "From 2012-2022, Harper represented Southeast and
--     South-Central Georgia in the State Senate". 408 votes, 619 sponsorships in 2017-2022 (dry run).
--   Burt Jones (14acb49e-85a6-4367-87fa-0a087d085912, Lieutenant Governor)
--     Open States ocd-person/ddfab174-3a42-42c0-946e-0ce3169c4d1b "Burt Jones" (Senate 25, to 2023-01-09).
--     https://ltgov.georgia.gov/burt-jones (read 2026-12-08): "Burt was elected to the State Senate for Georgia's 25th
--     District in 2012." 579 sponsorships in 2017-2022 (his votes carry no person id).
--   Jason Shaw (b7fc88c4-4051-47a8-85ac-4792e5dfec46, Public Service Commissioner)
--     Open States ocd-person/1ae9453d-dbed-48a1-a848-875745f8991a "Jason Shaw" (House 176, to 2019-01-03).
--     https://psc.ga.gov/about-the-psc/commissioners/jason-shaw/ (read 2026-12-08): "During his tenure in the Georgia General
--     Assembly he served four years as Chairman of the Georgia Legislative Rural Caucus". 79 sponsorships in 2017-2018.
--   Not linked (no official page read): Brad Raffensperger (Secretary of State; sos.ga.gov is behind a bot wall), Nikema
--   Williams (U.S. Representative; her House page states no state service). Follow-up 4x-ga-followups.
--   None of the three holds an Open States id today, and none of the ids is held by anyone (read 2026-12-08).
--
-- WHAT THIS DOES: inserts 3 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; each id is held by no one (or by this file on a re-run).
--   POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0632_ga_former_legislators_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '3ce6826c-234b-4335-958a-f6c44232c487';
  IF v_name IS NULL OR v_name NOT LIKE '%Harper%' THEN RAISE EXCEPTION 'CA_0632 PRE: politician 3ce6826c is %, expected Harper', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '14acb49e-85a6-4367-87fa-0a087d085912';
  IF v_name IS NULL OR v_name NOT LIKE '%Burt Jones%' THEN RAISE EXCEPTION 'CA_0632 PRE: politician 14acb49e is %, expected Burt Jones', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'b7fc88c4-4051-47a8-85ac-4792e5dfec46';
  IF v_name IS NULL OR v_name NOT LIKE '%Jason Shaw%' THEN RAISE EXCEPTION 'CA_0632 PRE: politician b7fc88c4 is %, expected Jason Shaw', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates' AND m.id_value IN ('ocd-person/393d3590-c044-4aef-a07a-437e9eca6632', 'ocd-person/ddfab174-3a42-42c0-946e-0ce3169c4d1b', 'ocd-person/1ae9453d-dbed-48a1-a848-875745f8991a')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0632)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0632 PRE: id already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('3ce6826c-234b-4335-958a-f6c44232c487', 'openstates', 'ocd-person/393d3590-c044-4aef-a07a-437e9eca6632', 'manual',
   'manual: GA Open States record "Tyler Harper" (Senate 7) checked 2026-12-08 against https://agr.georgia.gov/commissioner-tyler-harper ("From 2012-2022, Harper represented Southeast and South-Central Georgia in the State Senate"); bill-history 4.x GA (CA_0632)',
   now()),
  ('14acb49e-85a6-4367-87fa-0a087d085912', 'openstates', 'ocd-person/ddfab174-3a42-42c0-946e-0ce3169c4d1b', 'manual',
   'manual: GA Open States record "Burt Jones" (Senate 25) checked 2026-12-08 against https://ltgov.georgia.gov/burt-jones ("Burt was elected to the State Senate for Georgia''s 25th District in 2012"); bill-history 4.x GA (CA_0632)',
   now()),
  ('b7fc88c4-4051-47a8-85ac-4792e5dfec46', 'openstates', 'ocd-person/1ae9453d-dbed-48a1-a848-875745f8991a', 'manual',
   'manual: GA Open States record "Jason Shaw" (House 176) checked 2026-12-08 against https://psc.ga.gov/about-the-psc/commissioners/jason-shaw/ ("During his tenure in the Georgia General Assembly"); bill-history 4.x GA (CA_0632)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0632)'
     AND ((politician_id = '3ce6826c-234b-4335-958a-f6c44232c487' AND id_value = 'ocd-person/393d3590-c044-4aef-a07a-437e9eca6632')
       OR (politician_id = '14acb49e-85a6-4367-87fa-0a087d085912' AND id_value = 'ocd-person/ddfab174-3a42-42c0-946e-0ce3169c4d1b')
       OR (politician_id = 'b7fc88c4-4051-47a8-85ac-4792e5dfec46' AND id_value = 'ocd-person/1ae9453d-dbed-48a1-a848-875745f8991a'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0632 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0632)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0632 POST: % map rows carry the CA_0632 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0632 OK: Harper, Jones and Shaw hold their Open States ids (manual)';
END $$;

COMMIT;
