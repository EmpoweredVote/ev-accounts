-- CA_0661_mi_2019_hb4108_rc149_totals_from_house_journal.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x MI follow-ups
-- item 3, combined follow-ups run, worker B4).
--
-- =============================================================================
-- CA_0661: MI 2019-2020 HB 4108, House Roll Call No. 149 (2019-06-19, third reading) — stored totals 212-12 corrected to the
-- House Journal's 107-2
-- =============================================================================
-- WHY: the Open States dump lists every House member twice on this roll call (ocd-vote/304c0983-396c-4965-8e61-3d5016059836), and
-- the importer counted the doubled list: each stored member row carries yea_count 212, nay_count 12. Each held member was written
-- once (4 rows), so only the totals are wrong. The dump's own motion text says "Roll Call # 149 Yeas 107 Nays 2 Excused 0 Not
-- Voting 1".
--
-- PROOF: Journal of the House, No. 63, 2019-06-19 (https://www.legislature.mi.gov/documents/2019-2020/Journal/House/htm/
-- 2019-HJ-06-19-063.htm, fetched 2026-12-08; sha256 in .planning/research/bill-history/followups/mi/pages/INDEX.txt): "House Bill
-- No. 4108 ... Was read a third time and passed ... Roll Call No. 149 Yeas107 ... Nays2 Johnson, S. Reilly". The four stored members
-- (Albert, Bellino, Camilleri, Hauck) are in the Yeas list; their position 'yea' is right and is not changed.
--
-- OLD VALUES: yea_count 212, nay_count 12 on the 4 rows (ids in the gate below). New: 107, 2.
-- ⚠ A full re-load of MI 2019-2020 from the same dump would write 212-12 again: re-apply this file after one.
-- WHAT THIS DOES: updates 2 columns on 4 rows. Idempotent: a re-run updates 0 and the gate passes.
-- GATE: PRE — exactly these 4 rows carry the roll call's ocd-vote id in MI 2019-2020, all 'openstates', all 'yea', totals 212-12
-- (or 107-2 on a re-run). POST — all 4 rows hold 107-2.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0661_mi_2019_hb4108_rc149_totals_from_house_journal.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0661_rows (vote_id uuid) ON COMMIT DROP;
INSERT INTO ca0661_rows VALUES
  ('f6d616c4-4799-4f2c-bcc7-bb9cd49de210'),  -- Thomas A. Albert
  ('b77a5ae2-2235-4bb3-95b6-0052ab130e3c'),  -- Joseph N. Bellino Jr.
  ('a54db51c-41f8-4d36-a78f-46ce9d8f6c2f'),  -- Darrin Camilleri
  ('92ac4e8f-6333-4233-abb0-d7a9b6d819cf');  -- Roger Hauck

DO $$
DECLARE v_n int; v_bad text;
BEGIN
  SELECT count(*) INTO v_n FROM essentials.legislative_votes
   WHERE session_id = 'ea023edc-eb2a-4b19-8650-517680aed4a4'
     AND external_vote_id = 'ocd-vote/304c0983-396c-4965-8e61-3d5016059836';
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0661 PRE: % stored rows carry the roll call, expected 4', v_n; END IF;
  SELECT string_agg(r.vote_id || ': ' || coalesce(v.external_vote_id || ' ' || v.source || ' ' || v.position || ' ' || v.yea_count || '-' || v.nay_count, 'missing'), '; ')
    INTO v_bad
    FROM ca0661_rows r LEFT JOIN essentials.legislative_votes v ON v.id = r.vote_id
   WHERE v.id IS NULL OR v.external_vote_id <> 'ocd-vote/304c0983-396c-4965-8e61-3d5016059836'
      OR v.session_id <> 'ea023edc-eb2a-4b19-8650-517680aed4a4' OR v.source <> 'openstates' OR v.position <> 'yea'
      OR (v.yea_count, v.nay_count) NOT IN ((212, 12), (107, 2));
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0661 PRE: row is not as expected: %', v_bad; END IF;
END $$;

UPDATE essentials.legislative_votes v SET yea_count = 107, nay_count = 2
  FROM ca0661_rows r
 WHERE v.id = r.vote_id AND v.yea_count = 212 AND v.nay_count = 12;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0661_rows r JOIN essentials.legislative_votes v ON v.id = r.vote_id
   WHERE v.yea_count = 107 AND v.nay_count = 2;
  IF v_n <> 4 THEN RAISE EXCEPTION 'CA_0661 POST: % of 4 rows hold 107-2', v_n; END IF;
  RAISE NOTICE 'CA_0661 OK: HB 4108 House roll call 149 totals 107-2 (House Journal 2019-06-19)';
END $$;

COMMIT;
