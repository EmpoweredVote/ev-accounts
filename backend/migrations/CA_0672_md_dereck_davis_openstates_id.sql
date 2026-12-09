-- CA_0672_md_dereck_davis_openstates_id.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4.x MD follow-ups,
-- combined follow-ups run, worker A6).
--
-- =============================================================================
-- CA_0672: manual Open States person id for State Treasurer Dereck E. Davis (former Delegate, District 25)
-- =============================================================================
-- WHY: "a record follows the official" (ADR 0010 § 5, amendment 2026-12-05). CA_0626 linked Lierman and Elfreth and left
-- Davis for a follow-up because no page we read stated his House service. The Maryland Manual's entry for the State
-- Treasurer does. Never by name alone (ID-8 refused "Dereck Davis" by name: 5 namesakes): the row names the page read.
--
--   Dereck E. Davis (75378a96-8886-46eb-b0c1-37cbe2579265, State Treasurer)
--     Open States ocd-person/cd87b04a-34d3-4d81-aaf0-7e15a1df624a "Dereck E. Davis" (House of Delegates, District 25,
--     membership ending 2021-12-17; 2026-11 dump). https://msa.maryland.gov/msa/mdmanual/08conoff/treasurer/html/msa12208.html
--     (Maryland Manual, "STATE TREASURER / DERECK E. DAVIS, State Treasurer", read 2026-12-08): "State Treasurer since
--     December 17, 2021 ... Member of House of Delegates (Democrat), representing District 25, Prince George's County,
--     January 11, 1995 to December 17, 2021." The end date equals Open States' membership end. The Archives of Maryland
--     biography (MSA SC 3520-12208) says the same. Copies: .planning/research/bill-history/followups/md/pages/people/.
--   The id is held by no one today; Davis holds no Open States id today.
--   Expected gain (dry run): 10 sponsorships in MD 2021; the dump holds no votes for him.
--
-- WHAT THIS DOES: inserts 1 row (id_type 'openstates', match_method 'manual'). Overwrites nothing (OLD VALUES: none).
--   Idempotent: a re-run inserts 0 and the gate passes.
-- GATE: PRE — the politician exists with the expected name; the id is held by no one (or by this file on a re-run).
--   POST — the row present, 'manual', tagged; exactly 1 map row carries the tag.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0672_md_dereck_davis_openstates_id.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE v_name text; v_bad text;
BEGIN
  SELECT full_name INTO v_name FROM essentials.politicians WHERE id = '75378a96-8886-46eb-b0c1-37cbe2579265';
  IF v_name IS NULL OR v_name NOT LIKE 'Dereck%Davis' THEN RAISE EXCEPTION 'CA_0672 PRE: politician 75378a96 is %, expected Dereck E. Davis', coalesce(v_name, 'missing'); END IF;

  SELECT string_agg(m.id_value || ' -> ' || m.politician_id || ' (' || m.match_method || ')', '; ') INTO v_bad
    FROM essentials.legislative_politician_id_map m
   WHERE m.id_type = 'openstates'
     AND (m.id_value = 'ocd-person/cd87b04a-34d3-4d81-aaf0-7e15a1df624a' OR m.politician_id = '75378a96-8886-46eb-b0c1-37cbe2579265')
     AND NOT (m.match_method = 'manual' AND m.source LIKE '%(CA_0672)');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0672 PRE: id or person already linked: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (politician_id, id_type, id_value, match_method, source, verified_at)
VALUES
  ('75378a96-8886-46eb-b0c1-37cbe2579265', 'openstates', 'ocd-person/cd87b04a-34d3-4d81-aaf0-7e15a1df624a', 'manual',
   'manual: MD Open States record "Dereck E. Davis" (House District 25, to 2021-12-17) checked 2026-12-08 against https://msa.maryland.gov/msa/mdmanual/08conoff/treasurer/html/msa12208.html (Maryland Manual, State Treasurer: "Member of House of Delegates (Democrat), representing District 25, Prince George''s County, January 11, 1995 to December 17, 2021"); bill-history 4.x MD follow-ups (CA_0672)',
   now())
ON CONFLICT (id_type, id_value) DO NOTHING;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map
   WHERE id_type = 'openstates' AND match_method = 'manual' AND source LIKE '%(CA_0672)'
     AND politician_id = '75378a96-8886-46eb-b0c1-37cbe2579265' AND id_value = 'ocd-person/cd87b04a-34d3-4d81-aaf0-7e15a1df624a';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0672 POST: % of 1 row present', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.legislative_politician_id_map WHERE source LIKE '%(CA_0672)';
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0672 POST: % map rows carry the CA_0672 tag, expected 1', v_n; END IF;
  RAISE NOTICE 'CA_0672 OK: Dereck E. Davis holds his Open States id (manual)';
END $$;

COMMIT;
