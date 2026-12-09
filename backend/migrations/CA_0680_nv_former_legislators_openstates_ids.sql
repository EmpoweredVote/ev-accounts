-- CA_0680_nv_former_legislators_openstates_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x NV people
-- leads, combined follow-ups run, worker B8).
--
-- =============================================================================
-- CA_0680: manual Open States person ids for seven former Nevada legislators who now hold an office we track
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). The Nevada backfill (bill-history 4.x NV,
-- Open States 79th 2017, 81st 2021, specials 31st-36th) skipped the votes and sponsorships of former members we do not
-- hold. Seven of them hold an office we track. Each gets a trusted `manual` Open States id (CO CA_0581, CA CA_0606,
-- UT CA_0624 pattern). Never by name alone: each row names two official pages read 2026-12-08 — the Legislature's own
-- member page for a session in which the Open States record sits in the same chamber and district, and the current
-- office's own page (or one Legislature page) stating that legislative service. Pages saved in
-- .planning/research/bill-history/followups/nv/pages/. Task card: .planning/todos/2026-12-08-bill-history-4x-nv-people-leads.md.
--
--   Tick Segerblom (5ffa5251-…, Clark County Commissioner District E)
--     ocd-person/66d0e619-8383-4685-b9ac-ede3dc3b4cd7 "Tick Segerblom" (Senate, post 3, to 2018-12-31).
--     leg.state.nv.us/App/Legislator/A/Senate/79th2017/3: "Senator Tick Segerblom", "Nevada Senate, 2013 -Present".
--     clarkcountynv.gov/government/board_of_county_commissioners/district_e/biography.php: "serving in the state
--     Assembly from 2006 to 2012 and as a state senator from 2012 to 2018".
--   William McCurdy II (6cdeb125-…, Clark County Commissioner District D)
--     ocd-person/18b7087a-a521-445e-a475-5695e9db53b8 "William McCurdy II" (Assembly, post 6, 2016-11-09 to 2020-11-04).
--     leg.state.nv.us/App/Legislator/A/Assembly/79th2017/6: "Assemblyman William McCurdy II", "Nevada Assembly, 2017".
--     clarkcountynv.gov/…/district_d/biography.php: "previously served two terms (2016-2020) in the Nevada State
--     Legislature as the representative for Assembly District 6".
--   Olivia Diaz (168705cc-…, Las Vegas City Council Ward 3)
--     ocd-person/84499fa7-d989-4508-b794-41957f4991be "Olivia Diaz" (Assembly, post 11, to 2018-12-31; dump label "Diaz").
--     leg.state.nv.us/App/Legislator/A/Assembly/79th2017/11: "Assemblywoman Olivia Diaz", "Nevada Assembly, 2011-2017".
--     lasvegasnevada.gov/Government/Mayor-City-Council/Ward-3: "From 2010 to 2018, she served in the Nevada State
--     Assembly as the assemblywoman for District 11".
--   Aaron Ford (b71cb940-…, Attorney General to 2027-01-03, CA_0565; Governor-elect)
--     ocd-person/05db3ab9-9801-410f-9d35-2f184df77f8e "Aaron D. Ford" (Senate, post 11, to 2018-12-31).
--     leg.state.nv.us/App/Legislator/A/Senate/79th2017/11: "Senator Aaron D. Ford", "Majority Leader 2017".
--     ag.nv.gov/About/AG_Aaron_Ford: "A former State Senator, AG Ford previously served as both the Majority Leader and
--     the Minority Leader in the Nevada State Legislature".
--   Joe Hardy (df1a6a02-…, Mayor of Boulder City)
--     ocd-person/c88ba71c-5e41-4bf8-92d9-9e00683edfdf "Joseph (Joe) P. Hardy" (Senate, post 12, to 2022-11-09). The dump
--     also holds Cresent Hardy and Melissa Hardy (other people, other posts).
--     leg.state.nv.us/App/Legislator/A/Senate/81st2021/12: "Senator Joseph (Joe) P. Hardy", "Nevada Senate, 2010 -Present".
--     archive.leg.state.nv.us/Session/82nd2023/Bills/SR/SR5_EN.pdf (Senate Resolution 5, 2023): "In 2022, Joe was
--     elected as Mayor of Boulder City", inducting "Joseph Paul Hardy" for his service "as a member of both the Nevada
--     Senate and Assembly". (bcnv.org's mayor page was not found by script.)
--   Shondra Summers-Armstrong (6f433371-…, Las Vegas City Council Ward 5)
--     ocd-person/fd083d2a-961b-4ad3-9862-bc37b2fb272f "Shondra Summers-Armstrong" (Assembly, post 6, 2020-11-04 to 2024-11-19).
--     leg.state.nv.us/App/Legislator/A/Assembly/81st2021/6: "Assemblywoman Shondra Summers-Armstrong", "Nevada
--     Assembly, 2021". lasvegasnevada.gov/Government/Mayor-City-Council/Ward-5: "As a Nevada Assemblywoman,
--     Summers-Armstrong represented District 6 … she served in the 81st (2021) and 82nd (2023) Nevada Legislative sessions".
--   Andy Matthews (07a8598f-…, Controller; already holds LegiScan 22768 by name)
--     ocd-person/bbf6f3fd-1d49-482f-a406-98f9efc8561c "Andy Matthews" (Assembly, post 37, 2020-11-04 to 2022-11-09).
--     leg.state.nv.us/App/Legislator/A/Assembly/81st2021/37: "Assemblyman Andy Matthews", "Nevada Assembly, 2021".
--     controller.nv.gov: "From 2020-2022, Andy represented Assembly District 37 in the Nevada Legislature".
--   Each Open States record is the only person of that family name in the NV dump (Hardy aside, above). None of the
--   seven politicians holds an Open States id today, and none of the ids is held by anyone (gate below).
--   Left out: Irene Bustamante Adams (CCSD trustee District F; Open States 69a16235, Assembly 42): ccsd.net answered
--   scripts and a browser with a challenge page or 404 on 2026-12-08, so no page of her current office was read.
--
-- WHAT THIS DOES: inserts 7 rows (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — each politician exists with the expected family name and holds no other Open States id; each id is held
--   by no one (or, on a re-run, by that politician through this file). POST — all 7 rows present, 'manual', tagged;
--   exactly 7 map rows carry the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0680_nv_former_legislators_openstates_ids.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0680_rows (politician_id uuid, expect_name text, id_value text, page text) ON COMMIT DROP;
INSERT INTO ca0680_rows VALUES
  ('5ffa5251-9255-44ef-a5d5-8e158f29c6e5', 'Segerblom', 'ocd-person/66d0e619-8383-4685-b9ac-ede3dc3b4cd7',
   'NV Open States record "Tick Segerblom" (Senate 3) checked 2026-12-08 against leg.state.nv.us Senate/79th2017/3 and https://www.clarkcountynv.gov/government/board_of_county_commissioners/district_e/biography.php ("as a state senator from 2012 to 2018")'),
  ('6cdeb125-85fa-4e9c-80d3-7528a890fd0b', 'McCurdy', 'ocd-person/18b7087a-a521-445e-a475-5695e9db53b8',
   'NV Open States record "William McCurdy II" (Assembly 6) checked 2026-12-08 against leg.state.nv.us Assembly/79th2017/6 and https://www.clarkcountynv.gov/government/board_of_county_commissioners/district_d/biography.php ("two terms (2016-2020) … Assembly District 6")'),
  ('168705cc-2899-4432-b062-cb8583ac99e6', 'Diaz', 'ocd-person/84499fa7-d989-4508-b794-41957f4991be',
   'NV Open States record "Olivia Diaz" (Assembly 11) checked 2026-12-08 against leg.state.nv.us Assembly/79th2017/11 and https://www.lasvegasnevada.gov/Government/Mayor-City-Council/Ward-3 ("From 2010 to 2018 … assemblywoman for District 11")'),
  ('b71cb940-9a37-4935-8340-bf878c0ad288', 'Ford', 'ocd-person/05db3ab9-9801-410f-9d35-2f184df77f8e',
   'NV Open States record "Aaron D. Ford" (Senate 11) checked 2026-12-08 against leg.state.nv.us Senate/79th2017/11 and https://ag.nv.gov/About/AG_Aaron_Ford ("A former State Senator … Majority Leader")'),
  ('df1a6a02-6248-41df-8274-b589f6770aee', 'Hardy', 'ocd-person/c88ba71c-5e41-4bf8-92d9-9e00683edfdf',
   'NV Open States record "Joseph (Joe) P. Hardy" (Senate 12) checked 2026-12-08 against leg.state.nv.us Senate/81st2021/12 and Senate Resolution 5 (2023) https://archive.leg.state.nv.us/Session/82nd2023/Bills/SR/SR5_EN.pdf ("elected as Mayor of Boulder City")'),
  ('6f433371-e691-41ed-9f0e-580626e0cb32', 'Summers-Armstrong', 'ocd-person/fd083d2a-961b-4ad3-9862-bc37b2fb272f',
   'NV Open States record "Shondra Summers-Armstrong" (Assembly 6) checked 2026-12-08 against leg.state.nv.us Assembly/81st2021/6 and https://www.lasvegasnevada.gov/Government/Mayor-City-Council/Ward-5 ("served in the 81st (2021) and 82nd (2023)")'),
  ('07a8598f-666f-4ac5-b6ee-09cb9f815783', 'Matthews', 'ocd-person/bbf6f3fd-1d49-482f-a406-98f9efc8561c',
   'NV Open States record "Andy Matthews" (Assembly 37) checked 2026-12-08 against leg.state.nv.us Assembly/81st2021/37 and https://controller.nv.gov/ ("From 2020-2022, Andy represented Assembly District 37")');

DO $$
DECLARE r record; v_name text; v_bad text;
BEGIN
  FOR r IN SELECT * FROM ca0680_rows LOOP
    SELECT full_name INTO v_name FROM essentials.politicians WHERE id = r.politician_id;
    IF v_name IS NULL OR v_name NOT LIKE '%' || r.expect_name || '%' THEN
      RAISE EXCEPTION 'CA_0680 PRE: politician % is %, expected %', r.politician_id, coalesce(v_name, 'missing'), r.expect_name;
    END IF;
  END LOOP;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m JOIN ca0680_rows c ON c.id_value = m.id_value
   WHERE m.id_type = 'openstates'
     AND NOT (m.politician_id = c.politician_id AND m.match_method = 'manual' AND m.source LIKE '%(CA_0680)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0680 PRE: id already held: %', v_bad; END IF;

  SELECT string_agg(m.politician_id || ' holds ' || m.id_value, '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m JOIN ca0680_rows c ON c.politician_id = m.politician_id
   WHERE m.id_type = 'openstates' AND m.id_value <> c.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0680 PRE: politician already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
SELECT politician_id, 'openstates', id_value, 'manual',
       'manual: ' || page || '; bill-history 4x NV people leads (CA_0680)', now()
  FROM ca0680_rows
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map m JOIN ca0680_rows c
      ON c.politician_id = m.politician_id AND c.id_value = m.id_value
   WHERE m.id_type = 'openstates' AND m.match_method = 'manual' AND m.source LIKE '%(CA_0680)';
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0680 POST: % of 7 rows present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0680)';
  IF v_n <> 7 THEN RAISE EXCEPTION 'CA_0680 POST: % map rows carry the CA_0680 tag, expected 7', v_n; END IF;
  RAISE NOTICE 'CA_0680 OK: 7 former Nevada legislators hold their Open States ids (manual)';
END $$;

COMMIT;
