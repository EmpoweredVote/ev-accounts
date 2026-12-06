
-- CA_0544_sc_house_14_shealy_succeeds_rankin.sql
--
-- South Carolina House of Representatives, District 14 (office 8814e962-52cc-4d47-b6c0-3f2875469b4f,
-- chamber 9757f355-1764-4fad-bfa0-9199eb127bce). Our data still seated Luke S. Rankin; the House now
-- lists Richard L. "Rick" Shealy. Found by the duplicate-people review (PR #1853).
--
-- Slot CA_0544 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-06 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed.
--
-- ─── PRIOR VALUES (recorded because this migration overwrites them) ─────────────────────────
--   term 9d09343b-8476-4795-b676-ef2a5aeae8f5  Luke S. Rankin (4f8e9b8f-87c7-4767-8902-6df646a6525d)
--     term_start NULL, term_end NULL, start_precision 'unknown', how_ended NULL,
--     source 'South Carolina General Assembly member lists, … (CC_0126, SC-2)'
--   office 8814e962: is_vacant = false, vacant_since = NULL.  Measured 2026-12-06.
--
-- ─── SOURCES, AND WHAT EACH DATE IS A DATE *OF* ──────────────────────────────────────────
-- Read 2026-12-06 with curl from scstatehouse.gov, page text quoted.
--
-- WHO SITS. scstatehouse.gov/member.php?chamber=H lists each member as "District N" FOLLOWED BY the
--   name. The layout was checked on its neighbours before trusting it: "District 46 / Representative
--   Heath Sessions" and "District 67 / Representative G. Murrell Smith, Jr." (the Speaker) are both
--   right. The District 14 entry reads "District 14 / Representative Richard L. "Rick" Shealy / (R)".
--   His own page, member.php?code=1680113435, reads "Representative Richard L. "Rick" Shealy /
--   Republican - Laurens / District 14 - / Laurens County", session 2027-2028 (127).
-- WHO LEFT. member.php?code=1510227092 is now filed under "Former Members of the House" and headed
--   "Former Representative Luke S. Rankin / … House District 14".
-- THE TERM START. S.C. Constitution Art. III, Sec. 10 (scstatehouse.gov/scconstitution/A03.pdf):
--   "The terms of office of the Senators and Representatives chosen at a general election shall begin
--   on the Monday following such election." The 2026 general election was Tuesday 2026-11-03, so the
--   new term began Monday 2026-11-09 and Rankin's LAST DAY was 2026-11-08. No gap.
--   Rankin was not re-nominated (he lost the June 2026 Republican primary to Shealy, per news; not
--   relied on for any date), so how_ended = 'defeated'.
--
-- NEW PERSON. No row matches last_name 'Shealy' (active or not) and no race_candidates row carries
--   the name, checked 2026-12-06. His id is minted here. full_name follows the roster without the
--   nickname; "Rick" is his preferred name.
--
-- ROLLBACK: delete Shealy's term and person row; set term 9d09343b back to term_end NULL,
--   how_ended NULL and strip the ' | vacated: …' suffix from its source.
-- IDEMPOTENT: the person insert is ON CONFLICT DO NOTHING; vacate_office and seat_officeholder are
--   both no-ops on a re-run; every gate still passes.

BEGIN;

-- ── The plan: both sides of the seating ──────────────────────────────────────────────────
CREATE TEMP TABLE sc14_plan (politician_id uuid, who text) ON COMMIT DROP;
INSERT INTO sc14_plan (politician_id, who) VALUES
  ('4f8e9b8f-87c7-4767-8902-6df646a6525d'::uuid, 'Luke S. Rankin (out)'),
  ('0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid, 'Richard L. Shealy (in)');

-- ── Pre-check: the seat holds the person we expect, on the term we read ──────────────────
DO $$
DECLARE v_name text; v_term uuid; v_end date; v_vac boolean;
BEGIN
  SELECT p.full_name, t.id, t.term_end INTO v_name, v_term, v_end
    FROM essentials.office_terms t JOIN essentials.politicians p ON p.id = t.politician_id
   WHERE t.id = '9d09343b-8476-4795-b676-ef2a5aeae8f5'::uuid AND t.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid;
  IF v_term IS NULL THEN
    RAISE EXCEPTION 'CA_0544 pre-check: term 9d09343b-8476-4795-b676-ef2a5aeae8f5 is not on office 8814e962-52cc-4d47-b6c0-3f2875469b4f';
  END IF;
  IF v_name IS DISTINCT FROM 'Luke S. Rankin' THEN
    RAISE EXCEPTION 'CA_0544 pre-check: term 9d09343b-8476-4795-b676-ef2a5aeae8f5 belongs to %, expected Luke S. Rankin', v_name;
  END IF;
  -- Re-run: the term is already closed at the planned date. Anything else that is closed is a surprise.
  IF v_end IS NOT NULL AND v_end <> DATE '2026-11-09' - 1 THEN
    RAISE EXCEPTION 'CA_0544 pre-check: term 9d09343b-8476-4795-b676-ef2a5aeae8f5 already ends %, expected NULL or %', v_end, DATE '2026-11-09' - 1;
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.office_terms t
              WHERE t.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid AND t.id <> '9d09343b-8476-4795-b676-ef2a5aeae8f5'::uuid
                AND t.politician_id IS DISTINCT FROM '0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid) THEN
    RAISE EXCEPTION 'CA_0544 pre-check: office 8814e962-52cc-4d47-b6c0-3f2875469b4f carries a term this migration did not read';
  END IF;
END $$;

-- ── The arrival: a new person row ────────────────────────────────────────────────────────
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, preferred_name, is_active, source, data_source)
VALUES ('0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid, 'Richard L. Shealy', 'Richard', 'Shealy', 'Rick', true,
        'scstatehouse.gov/member.php?chamber=H, "District 14 / Representative Richard L. "Rick" Shealy (R)", read 2026-12-06 | CA_0544', 'manual')
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE dupes int;
BEGIN
  SELECT count(*) INTO dupes FROM essentials.politicians p
   WHERE p.is_active AND p.id <> '0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid
     AND ((p.first_name ILIKE 'Richard' AND p.last_name ILIKE 'Shealy') OR p.full_name ILIKE 'Richard L. Shealy');
  IF dupes > 0 THEN
    RAISE EXCEPTION 'CA_0544: % active row(s) already carry this name; merge instead of creating', dupes;
  END IF;
END $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — closes Rankins House 14 term at 2026-11-08 and opens Shealys at 2026-11-09.

-- Snapshot what the cached column says, and what office_terms says, for every race row belonging to
-- a person this migration touches. `expected` is reconcile-incumbency.mjs's own SQL.
--
-- ⚠ KEEP THE `expected` EXPRESSION AND THE THREE WHERE CLAUSES CHARACTER-IDENTICAL TO THE SCRIPT
-- (backend/scripts/reconcile-incumbency.mjs, computeIncumbencyDrift). If they drift apart, this
-- passes while CI fails, which is worse than having no guard — you would then believe the question
-- had been asked.
CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM sc14_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲
-- ═════════════════════════════════════════════════════════════════════════════════════════

-- ── Close the outgoing term: last day served 2026-11-09 minus one ─────────────────────
SELECT essentials.vacate_office(
  '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid,
  DATE '2026-11-09',
  'Term ended 2026-11-08: the term of the member chosen at the 2026-11-03 general election began Monday 2026-11-09 (S.C. Const. Art. III, Sec. 10); scstatehouse.gov member page now headed "Former Representative Luke S. Rankin", read 2026-12-06 | CA_0544',
  'defeated');

-- ── Seat the arrival ─────────────────────────────────────────────────────────────────────
SELECT essentials.seat_officeholder(
  '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid,
  '0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid,
  DATE '2026-11-09',
  'Elected 2026-11-03; term began Monday 2026-11-09 under S.C. Const. Art. III, Sec. 10 ("shall begin on the Monday following such election"); scstatehouse.gov House roster lists him for District 14, read 2026-12-06 | CA_0544',
  'elected',
  'day');

-- 🔴 seat_officeholder does NOT clear is_vacant; vacate_office set it a moment ago.
UPDATE essentials.offices
   SET is_vacant = false, vacant_since = NULL
 WHERE id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid;

-- ═════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK B — PASTE AFTER YOUR LAST WRITE TO essentials.office_terms, BEFORE COMMIT ▼▼

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM sc14_plan;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

-- ▲▲ END OF BLOCK B ▲▲
-- ═════════════════════════════════════════════════════════════════════════════════════════

-- ── Post-verify: the end state, read back ────────────────────────────────────────────────
DO $$
DECLARE v_end date; v_how text; v_new_start date; v_new_pid uuid; v_cur uuid; v_vac boolean; v_n int;
BEGIN
  SELECT term_end, how_ended INTO v_end, v_how FROM essentials.office_terms WHERE id = '9d09343b-8476-4795-b676-ef2a5aeae8f5'::uuid;
  IF v_end IS DISTINCT FROM DATE '2026-11-09' - 1 OR v_how IS DISTINCT FROM 'defeated' THEN
    RAISE EXCEPTION 'CA_0544 post: outgoing term ends % (%), expected % (defeated)', v_end, v_how, DATE '2026-11-09' - 1;
  END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms
   WHERE office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid AND politician_id = '0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid
     AND term_start = DATE '2026-11-09' AND term_end IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0544 post: % open term(s) for the arrival from 2026-11-09, expected 1', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms WHERE office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid;
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0544 post: office carries % terms, expected 2', v_n; END IF;
  SELECT och.politician_id INTO v_cur FROM essentials.office_current_holder och WHERE och.office_id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid;
  IF v_cur IS DISTINCT FROM '0dab6e97-d3e5-4214-b1a3-0606a14b1bb9'::uuid THEN
    RAISE EXCEPTION 'CA_0544 post: current holder is %, expected 0dab6e97-d3e5-4214-b1a3-0606a14b1bb9', v_cur;
  END IF;
  SELECT is_vacant INTO v_vac FROM essentials.offices WHERE id = '8814e962-52cc-4d47-b6c0-3f2875469b4f'::uuid;
  IF v_vac THEN RAISE EXCEPTION 'CA_0544 post: office still flagged vacant'; END IF;
  RAISE NOTICE 'CA_0544: Luke S. Rankin closed at %, Richard L. Shealy seated from 2026-11-09', DATE '2026-11-09' - 1;
END $$;

COMMIT;
