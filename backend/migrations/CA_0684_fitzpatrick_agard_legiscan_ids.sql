-- CA_0684_fitzpatrick_agard_legiscan_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-09 (bill-history follow-ups run 2,
-- worker B1: "auto-fill on add", closing the MO and WI people-leads files).
--
-- =============================================================================
-- CA_0684: LegiScan ids (and one Open States id) for two former legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5). Both are in data/bill-history/skipped-people.tsv (their past votes were
-- skipped as not held) and both hold an office we track. Found by a name lead over the list (never a link by itself); each is
-- confirmed by the office's own page and the seat history. Pages saved with sha256 in
-- .planning/research/bill-history/followups/{mo,wi}/pages-fu2/INDEX.txt.
--
--   Scott Fitzpatrick (07c45d17-2e7c-4e9f-833e-b4da59042139, Missouri State Auditor)
--     https://auditor.mo.gov/AboutUs/Auditor (read 2026-12-09): "served ... as a member of the Missouri House of Representatives
--     from 2013-2019"; "first elected State Representative in 2012 ... to represent Barry and portions of Stone and Lawrence
--     counties". LegiScan 14179 "Scott Fitzpatrick" is Rep HD-158 in every MO dataset 2013 to 2019 (one record; Vote Smart
--     139290 throughout). Open States ocd-person/b97b03ba-eee1-4f52-8815-3d7e61dbbc22 "Scott Fitzpatrick": Representative,
--     post 158, membership ending 2019-01-14 (2026-11 dump). Same seat, same years as the page. List: MO 2018 738 votes,
--     27 sponsorships; 2019 16 sponsorships.
--   Melissa Agard, formerly Melissa Sargent (d0f404ea-5074-4f6b-b87f-83bf20294ae8, Dane County Executive)
--     https://exec.danecounty.gov/ (read 2026-12-09): "first elected to the State Assembly in November 2012, and served five
--     terms in the Wisconsin State Legislature"; "elected to the State Senate in November 2020". She already holds Open States
--     ocd-person/83cddc19-9686-4ff8-ab25-c006b2148c7b ('manual'): Senator, post 16, 2021-01-04 to 2025-01-06. LegiScan 15724
--     keeps one record through the name change: "Melissa Sargent" Rep HD-048 in every WI dataset 2013 to 2020, then Sen SD-016
--     (named "Melissa Agard" from the 2021-2022 dataset), Vote Smart 122290 throughout. List: 868 votes over WI 2017-2023S1.
--   Neither id is held by anyone, and neither politician holds a legiscan row (read 2026-12-09). Fitzpatrick holds no
--   openstates row.
--
-- WHAT THIS DOES: inserts 3 rows (two 'legiscan', one 'openstates'; match_method 'manual'). Overwrites nothing
--   (OLD VALUES: none). Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected name; no row of these ids or of these people's id types exists except
--   this file's. POST — the 3 rows present, 'manual', tagged; exactly 3 map rows carry the tag.
-- AFTER: npx tsx scripts/bill-history/fill-on-add.ts --ids legiscan:14179,openstates:ocd-person/b97b03ba-eee1-4f52-8815-3d7e61dbbc22,legiscan:15724
--   (dry run, then --apply): MO 2018/2019 and WI 2017-2023S1 supplements (--no-chamber), WI 2020S1 disk load (--only-people).
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0684_fitzpatrick_agard_legiscan_ids.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '07c45d17-2e7c-4e9f-833e-b4da59042139';
  IF v_name IS DISTINCT FROM 'Scott Fitzpatrick' THEN RAISE EXCEPTION 'CA_0684 PRE: politician 07c45d17 is %, expected Scott Fitzpatrick', coalesce(v_name, 'missing'); END IF;
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = 'd0f404ea-5074-4f6b-b87f-83bf20294ae8';
  IF v_name IS DISTINCT FROM 'Melissa Agard' THEN RAISE EXCEPTION 'CA_0684 PRE: politician d0f404ea is %, expected Melissa Agard', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_type || ' ' || m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE ((m.id_type = 'legiscan' AND (m.id_value IN ('14179', '15724')
             OR m.politician_id IN ('07c45d17-2e7c-4e9f-833e-b4da59042139', 'd0f404ea-5074-4f6b-b87f-83bf20294ae8')))
       OR (m.id_type = 'openstates' AND (m.id_value = 'ocd-person/b97b03ba-eee1-4f52-8815-3d7e61dbbc22'
             OR m.politician_id = '07c45d17-2e7c-4e9f-833e-b4da59042139')))
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0684)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0684 PRE: id or person already held: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('07c45d17-2e7c-4e9f-833e-b4da59042139', 'legiscan', '14179', 'manual',
   'manual: MO LegiScan person 14179 "Scott Fitzpatrick" (Rep HD-158, 2013-2019) checked 2026-12-09 against https://auditor.mo.gov/AboutUs/Auditor ("a member of the Missouri House of Representatives from 2013-2019"); bill-history run 2 fill-on-add (CA_0684)',
   now()),
  ('07c45d17-2e7c-4e9f-833e-b4da59042139', 'openstates', 'ocd-person/b97b03ba-eee1-4f52-8815-3d7e61dbbc22', 'manual',
   'manual: MO Open States person "Scott Fitzpatrick" (Representative, post 158, to 2019-01-14) checked 2026-12-09 against https://auditor.mo.gov/AboutUs/Auditor ("a member of the Missouri House of Representatives from 2013-2019"); bill-history run 2 fill-on-add (CA_0684)',
   now()),
  ('d0f404ea-5074-4f6b-b87f-83bf20294ae8', 'legiscan', '15724', 'manual',
   'manual: WI LegiScan person 15724 "Melissa Sargent" / "Melissa Agard" (Rep HD-048 2013-2020, Sen SD-016 2021-) checked 2026-12-09 against https://exec.danecounty.gov/ ("first elected to the State Assembly in November 2012"; "elected to the State Senate in November 2020") and her Open States seat (Senator 16, 2021-2025); bill-history run 2 fill-on-add (CA_0684)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE match_method = 'manual' AND source LIKE '%(CA_0684)'
     AND ((politician_id = '07c45d17-2e7c-4e9f-833e-b4da59042139' AND id_type = 'legiscan' AND id_value = '14179')
       OR (politician_id = '07c45d17-2e7c-4e9f-833e-b4da59042139' AND id_type = 'openstates' AND id_value = 'ocd-person/b97b03ba-eee1-4f52-8815-3d7e61dbbc22')
       OR (politician_id = 'd0f404ea-5074-4f6b-b87f-83bf20294ae8' AND id_type = 'legiscan' AND id_value = '15724'));
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0684 POST: % of 3 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0684)';
  IF v_n <> 3 THEN RAISE EXCEPTION 'CA_0684 POST: % map rows carry the CA_0684 tag, expected 3', v_n; END IF;
  RAISE NOTICE 'CA_0684 OK: Fitzpatrick (LegiScan + Open States) and Agard (LegiScan) linked (manual)';
END $$;

COMMIT;
