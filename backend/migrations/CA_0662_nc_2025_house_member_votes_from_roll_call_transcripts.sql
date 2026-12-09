-- CA_0662_nc_2025_house_member_votes_from_roll_call_transcripts.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 (bill-history 4x NC follow-ups
-- item 4, combined follow-ups run, worker B5).
--
-- =============================================================================
-- CA_0662: NC 2025-2026 (LegiScan session 2189) — nine House member votes corrected from ncleg.gov's roll-call transcripts
-- =============================================================================
-- WHY: the overlap gate (4-nc/overlap-2025, 2026-12-08) listed 83 member disagreements between Open States and LegiScan for
-- NC 2025. Re-paired by the official roll-call URL (Open States' vote source = LegiScan's state_link; all 774 Open States
-- roll calls pair one-to-one), 74 of them were the gate pairing the wrong roll call of the same bill and day (H48 RC 6/7/10,
-- S1074 RC 760/776; LegiScan's totals there are lower, see below) and are not disagreements. The other 9 are real: on each,
-- the official transcript agrees with Open States, and the stored row (LegiScan's) is wrong.
--
-- PROOF: https://www.ncleg.gov/Legislation/Votes/RollCallVoteTranscript/2025/H/<RC>, fetched 2026-12-08, sha256 in
-- .planning/research/bill-history/followups/nc/pages/INDEX.txt. Each transcript lists all 120 members by section
-- (Ayes / Noes / Not Voting / Excused Absence, per party):
--   RC 128 HB 479 2025-04-15 Second Reading   Cervania  under Ayes   (stored not_voting)
--   RC 130 HB 244 2025-04-16 Second Reading   Harrison  under Noes   (stored not_voting)
--   RC 637 HB 696 2026-04-28 R3 C RPT Adoption Goodwin  under Ayes   (stored nay)
--   RC 689 HB 1029 2026-06-09 Second Reading  Hawkins   under Ayes   (stored nay)
--   RC 690 SB 889 2026-06-09 Second Reading   Belk      under Noes   (stored yea)
--   RC 702 SB 889 2026-06-10 Third Reading    Cervania  under Noes   (stored yea)
--   RC 696 SB 587 2026-06-10 Second Reading   Blackwell under Ayes   (stored not_voting)
--   RC 797 SB 445 2026-08-04 C RPT Adoption   Dahle, Clark under Ayes (stored nay)
-- Control: the same reader with one label flipped reports 1 mismatch (followups/nc/bin/offcheck.py).
--
-- OLD VALUES (read 2026-12-08 from production; every row source 'legiscan', session 75af91b8-…):
--   8e223e11-dc52-427c-86bb-335dc40404d2 Maria Cervania    legiscan-1549116 not_voting -> yea
--   bd613bf1-4190-48ad-b897-11d956d5bd3c Pricey Harrison   legiscan-1550039 not_voting -> nay
--   fe28172a-bc5c-4a19-84ad-9b1c677354df Edward C. Goodwin legiscan-1690498 nay        -> yea
--   f7c2ac72-02ae-4f3c-997c-8bcabae4caf8 Zack Hawkins      legiscan-1707342 nay        -> yea
--   1fb43e58-afdf-414a-909a-18b78cfe922e Mary Belk         legiscan-1707343 yea        -> nay
--   aa86d714-3e5e-404e-b85a-ad4db5af23f9 Maria Cervania    legiscan-1707957 yea        -> nay
--   8694ddbf-ffb0-4437-be02-c4028c90ff9a Hugh Blackwell    legiscan-1708030 not_voting -> yea
--   f2d135f3-05e6-418b-82a6-70f1ba858f3c Allison A. Dahle  legiscan-1716499 nay        -> yea
--   d97af833-ffc7-4bdf-99d3-61634c97546b Tracy Clark       legiscan-1716499 nay        -> yea
--
-- NOT CHANGED: yea_count / nay_count. LegiScan's 2026 House roll calls leave out the members the transcript lists under
-- "(Unaffiliated)" (Cunningham, Majeed), so its totals run 1-3 under the official ones on ~120 roll calls; that is a
-- systematic gap for the § 3a merge (Open States, which holds the full list, becomes the base), not a per-row fix.
--
-- ⚠ NC 2025 is the current session on the weekly LegiScan feed: its importer refreshes `position` when a bill's LegiScan
-- record changes, and it does not read legiscan-corrections.tsv. If LegiScan still carries these values, a refresh of
-- one of these seven bills writes them back: re-apply this file after one (idempotent). The same nine are in
-- backend/data/bill-history/legiscan-corrections.tsv so a disk load or supplement of 2189 keeps them out.
-- GATE: PRE — the 9 rows exist in NC 2025, source 'legiscan', on their roll calls, with the old (or, on a re-run, new)
-- position: all 9 old (first run) or all 9 new (re-run), never a mix. POST — all 9 hold the new position.
--
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0662_nc_2025_house_member_votes_from_roll_call_transcripts.sql
-- =============================================================================

BEGIN;

CREATE TEMP TABLE ca0662_rows (vote_id uuid, rc text, old_pos text, new_pos text) ON COMMIT DROP;
INSERT INTO ca0662_rows VALUES
  ('8e223e11-dc52-427c-86bb-335dc40404d2', 'legiscan-1549116', 'not_voting', 'yea'),  -- Cervania, HB 479 RC 128
  ('bd613bf1-4190-48ad-b897-11d956d5bd3c', 'legiscan-1550039', 'not_voting', 'nay'),  -- Harrison, HB 244 RC 130
  ('fe28172a-bc5c-4a19-84ad-9b1c677354df', 'legiscan-1690498', 'nay',        'yea'),  -- Goodwin, HB 696 RC 637
  ('f7c2ac72-02ae-4f3c-997c-8bcabae4caf8', 'legiscan-1707342', 'nay',        'yea'),  -- Hawkins, HB 1029 RC 689
  ('1fb43e58-afdf-414a-909a-18b78cfe922e', 'legiscan-1707343', 'yea',        'nay'),  -- Belk, SB 889 RC 690
  ('aa86d714-3e5e-404e-b85a-ad4db5af23f9', 'legiscan-1707957', 'yea',        'nay'),  -- Cervania, SB 889 RC 702
  ('8694ddbf-ffb0-4437-be02-c4028c90ff9a', 'legiscan-1708030', 'not_voting', 'yea'),  -- Blackwell, SB 587 RC 696
  ('f2d135f3-05e6-418b-82a6-70f1ba858f3c', 'legiscan-1716499', 'nay',        'yea'),  -- Dahle, SB 445 RC 797
  ('d97af833-ffc7-4bdf-99d3-61634c97546b', 'legiscan-1716499', 'nay',        'yea');  -- Clark, SB 445 RC 797

DO $$
DECLARE v_bad text; v_old int; v_new int;
BEGIN
  SELECT string_agg(r.vote_id || ': ' || coalesce(v.external_vote_id || ' ' || v.source || ' ' || v.position, 'missing'), '; ')
    INTO v_bad
    FROM ca0662_rows r LEFT JOIN essentials.legislative_votes v ON v.id = r.vote_id
   WHERE v.id IS NULL OR v.session_id <> '75af91b8-6704-40ff-8087-c93b4864c41b' OR v.source <> 'legiscan'
      OR v.external_vote_id <> r.rc;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0662 PRE: row is not as expected: %', v_bad; END IF;
  -- Every row holds its OLD value (first run) or every row its NEW one (re-run); a mix means the file or the data moved.
  SELECT count(*) FILTER (WHERE v.position = r.old_pos), count(*) FILTER (WHERE v.position = r.new_pos)
    INTO v_old, v_new
    FROM ca0662_rows r JOIN essentials.legislative_votes v ON v.id = r.vote_id;
  IF NOT (v_old = 9 OR v_new = 9) THEN
    RAISE EXCEPTION 'CA_0662 PRE: % of 9 rows hold the recorded old position, % the new one', v_old, v_new;
  END IF;
END $$;

UPDATE essentials.legislative_votes v SET position = r.new_pos
  FROM ca0662_rows r
 WHERE v.id = r.vote_id AND v.position = r.old_pos;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0662_rows r JOIN essentials.legislative_votes v ON v.id = r.vote_id
   WHERE v.position = r.new_pos;
  IF v_n <> 9 THEN RAISE EXCEPTION 'CA_0662 POST: % of 9 rows hold the official position', v_n; END IF;
  RAISE NOTICE 'CA_0662 OK: 9 NC 2025 House member votes set from ncleg.gov roll-call transcripts';
END $$;

COMMIT;
