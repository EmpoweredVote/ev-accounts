-- CA_0702_ms_2026_johnson_sb2828_from_vote_sheet.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history 4x MS follow-ups
-- item 2, follow-ups run 3, worker B1).
--
-- =============================================================================
-- CA_0702: MS 2026 (LegiScan 2249) — Rep. Robert L. Johnson III on the SB 2828 House conference report, set to the vote sheet
-- =============================================================================
-- WHY: the keep-LegiScan merge of MS 2026 (Chris 2026-12-10) keeps LegiScan's value where the two sources disagree, so each
-- disagreement is settled on the record first. After CA_0701 and the chamber-person-fixes.tsv rows (the House's bare "Johnson"
-- is Rep. Robert L. Johnson III, HD-94), its dry run lists exactly one: SB 2828, House conference report adopted 2026-04-01,
-- 94-21 — Open States "nay", LegiScan "yea".
--
-- PROOF: https://billstatus.ls.state.ms.us/2026/pdf/votes/house/0860011.pdf (fetched 2026-12-08, sha256
-- 4ff0ccf4112e5a485b61776311de72cbb5ca5dab30f794d26fcddf205b5f5a99): "Nays--Bailey (49th), Banks, ... James-Jones, Johnson,
-- Karriem, ... Total--21." The House has one Johnson (122 members listed, each once). The sheet agrees with Open States.
--
-- OLD VALUE (read 2026-12-10 from production; source 'legiscan', session 2b487304-32f8-4f76-92e0-0c14c9fbc1d3, roll_call_id /
-- confirmed_from / worked_out NULL; yea_count / nay_count 94-21 since CA_0701):
--   f8805703-101e-4782-85ef-b4c9a45f7ed7 Robert L. Johnson III (71a28a20) legiscan-1675123 SB2828 2026-04-01 yea -> nay
-- Not added to legiscan-corrections.tsv: after the merge the session is openstates+legiscan, so the disk loader and supplement
-- refuse it and the weekly job adds only missing rows (it never rewrites this one). The weekly upsert path, which could, no
-- longer runs on 2249.
-- GATE: PRE — the row exists as listed, at 'yea' (first run) or 'nay' (re-run). POST — 'nay'.
-- ROLLBACK: set the row back to 'yea'.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0702_ms_2026_johnson_sb2828_from_vote_sheet.sql
-- =============================================================================

BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.legislative_votes
   WHERE id = 'f8805703-101e-4782-85ef-b4c9a45f7ed7' AND session_id = '2b487304-32f8-4f76-92e0-0c14c9fbc1d3' AND source = 'legiscan'
     AND politician_id = '71a28a20-f6c4-4bd5-8738-aa5e39faf280' AND external_vote_id = 'legiscan-1675123'
     AND position IN ('yea', 'nay') AND roll_call_id IS NULL AND confirmed_from IS NULL AND worked_out IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0702 PRE: the row is not as listed (% found)', n; END IF;
END $$;

UPDATE essentials.legislative_votes SET position = 'nay'
 WHERE id = 'f8805703-101e-4782-85ef-b4c9a45f7ed7' AND session_id = '2b487304-32f8-4f76-92e0-0c14c9fbc1d3' AND position = 'yea';

DO $$
BEGIN
  IF (SELECT position FROM essentials.legislative_votes WHERE id = 'f8805703-101e-4782-85ef-b4c9a45f7ed7'
        AND session_id = '2b487304-32f8-4f76-92e0-0c14c9fbc1d3') IS DISTINCT FROM 'nay' THEN
    RAISE EXCEPTION 'CA_0702 POST: the row is not nay';
  END IF;
  RAISE NOTICE 'CA_0702 POST: Johnson SB 2828 House 2026-04-01 = nay';
END $$;

COMMIT;
