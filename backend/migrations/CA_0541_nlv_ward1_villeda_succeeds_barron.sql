
-- CA_0541_nlv_ward1_villeda_succeeds_barron.sql
--
-- North Las Vegas City Council, Ward 1 (office de4949bd-f9b2-497e-8411-8978d4898ffc, chamber
-- 4ae3fe31-c4fc-469c-91bb-e7261ae455ab). Our data still seated Isaac E. Barrón; the city now lists
-- Esmeralda Villeda. Found by the duplicate-people review (PR #1853, CA_0536).
--
-- Slot CA_0541 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-06 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed.
--
-- ─── PRIOR VALUES (recorded because this migration overwrites them) ─────────────────────────
--   term 42012338-7da5-4c91-bf90-5415c6fc6d36  Isaac E. Barrón (59c8b352-1ffb-44fc-89c2-68627ade8a8c)
--     term_start NULL, term_end NULL, start_precision 'unknown', how_ended NULL,
--     source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'
--   office de4949bd: is_vacant = false, vacant_since = NULL.  Measured 2026-12-06.
--
-- ─── SOURCES, AND WHAT EACH DATE IS A DATE *OF* ──────────────────────────────────────────
-- Read 2026-12-06 from the publishers' own page text (browser innerText / curl), not a summary.
--
-- WHO SITS. cityofnorthlasvegas.com/our-city/city-council/ward-1, page title "Ward 1: Councilwoman
--   Esmeralda Villeda | City of North Las Vegas"; body: "Ward 1 Councilwoman Esmeralda Villeda is a
--   North Las Vegas native and a first-generation American."
-- THE ELECTION. cityofnorthlasvegas.com/our-city/elections: "General elections are held on the first
--   Tuesday after the first Monday in November in even-numbered years." and "The following City of
--   North Las Vegas offices are up for general election in 2026: Council Ward 1". That is 2026-11-03.
-- THE TERM START. North Las Vegas City Charter Sec. 5.080(3) (leg.state.nv.us/CityCharters/CtyNLVCC.html):
--   "The officers so elected shall qualify and enter upon the discharge of their respective duties on
--   the 1st day of the month next following their election." So Villeda's term starts 2026-12-01 and
--   Barrón's LAST DAY is 2026-11-30. vacate_office() is given the first empty day, 2026-12-01, and
--   writes term_end = 2026-11-30. There is no gap between them.
--   (Ballotpedia, not official, gives the same end date, 2026-11-30.)
--
-- NEW PERSON. No row matches last_name 'Villeda' (active or not) and no race_candidates row carries the
--   name, checked 2026-12-06. Her id is minted here.
--
-- ─── ALSO CHECKED, DELIBERATELY NOT CHANGED ──────────────────────────────────────────────
-- Barrón's CCSD appointed-trustee seat (office 44cc2176-39e7-44d9-ad59-715ac4098acd, term
--   9b220b92-8c0f-4c4e-9ca4-b78d88930070). ccsd.net "Board of School Trustees" still reads
--   "Isaac Barron / Member / North Las Vegas" on 2026-12-06. Left alone.
-- The same city site now lists "Mayor Daniele Monroe-Moreno" and "Ward 3: Councilwoman Ida Zeiler",
--   while our data seats Pamela Goynes-Brown and Scott Black. Those two seats are out of this
--   migration's scope and are reported for a separate fix.
--
-- ROLLBACK: delete Villeda's term and person row; set term 42012338 back to term_end NULL,
--   how_ended NULL and strip the ' | vacated: …' suffix from its source.
-- IDEMPOTENT: the person insert is ON CONFLICT DO NOTHING; vacate_office and seat_officeholder are
--   both no-ops on a re-run; every gate still passes.

BEGIN;

-- ── The plan: both sides of the seating ──────────────────────────────────────────────────
CREATE TEMP TABLE nlv_plan (politician_id uuid, who text) ON COMMIT DROP;
INSERT INTO nlv_plan (politician_id, who) VALUES
  ('59c8b352-1ffb-44fc-89c2-68627ade8a8c'::uuid, 'Isaac E. Barrón (out)'),
  ('8d295b45-7e0d-4b0c-bc5a-112eea7fb26b'::uuid, 'Esmeralda Villeda (in)');

-- ── Pre-check: the seat holds the person we expect, on the term we read ──────────────────
DO $$
DECLARE v_name text; v_term uuid; v_end date; v_vac boolean;
BEGIN
  SELECT p.full_name, t.id, t.term_end INTO v_name, v_term, v_end
    FROM essentials.office_terms t JOIN essentials.politicians p ON p.id = t.politician_id
   WHERE t.id = '42012338-7da5-4c91-bf90-5415c6fc6d36'::uuid AND t.office_id = 'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid;
  IF v_term IS NULL THEN
    RAISE EXCEPTION 'CA_0541 pre-check: term 42012338-7da5-4c91-bf90-5415c6fc6d36 is not on office de4949bd-f9b2-497e-8411-8978d4898ffc';
  END IF;
  IF v_name IS DISTINCT FROM 'Isaac E. Barrón' THEN
    RAISE EXCEPTION 'CA_0541 pre-check: term 42012338-7da5-4c91-bf90-5415c6fc6d36 belongs to %, expected Isaac E. Barrón', v_name;
  END IF;
  -- Re-run: the term is already closed at the planned date. Anything else that is closed is a surprise.
  IF v_end IS NOT NULL AND v_end <> DATE '2026-12-01' - 1 THEN
    RAISE EXCEPTION 'CA_0541 pre-check: term 42012338-7da5-4c91-bf90-5415c6fc6d36 already ends %, expected NULL or %', v_end, DATE '2026-12-01' - 1;
  END IF;
  IF EXISTS (SELECT 1 FROM essentials.office_terms t
              WHERE t.office_id = 'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid AND t.id <> '42012338-7da5-4c91-bf90-5415c6fc6d36'::uuid
                AND t.politician_id IS DISTINCT FROM '8d295b45-7e0d-4b0c-bc5a-112eea7fb26b'::uuid) THEN
    RAISE EXCEPTION 'CA_0541 pre-check: office de4949bd-f9b2-497e-8411-8978d4898ffc carries a term this migration did not read';
  END IF;
END $$;

-- ── The arrival: a new person row ────────────────────────────────────────────────────────
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
VALUES ('8d295b45-7e0d-4b0c-bc5a-112eea7fb26b'::uuid, 'Esmeralda Villeda', 'Esmeralda', 'Villeda', true,
        'cityofnorthlasvegas.com/our-city/city-council/ward-1, "Ward 1 Councilwoman Esmeralda Villeda", read 2026-12-06 | CA_0541', 'manual')
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE dupes int;
BEGIN
  SELECT count(*) INTO dupes FROM essentials.politicians p
   WHERE p.is_active AND p.id <> '8d295b45-7e0d-4b0c-bc5a-112eea7fb26b'::uuid
     AND ((p.first_name ILIKE 'Esmeralda' AND p.last_name ILIKE 'Villeda') OR p.full_name ILIKE 'Esmeralda Villeda');
  IF dupes > 0 THEN
    RAISE EXCEPTION 'CA_0541: % active row(s) already carry this name; merge instead of creating', dupes;
  END IF;
END $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — closes Barróns Ward 1 term at 2026-11-30 and opens Villedas at 2026-12-01.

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
   AND rc.politician_id IN (SELECT politician_id FROM nlv_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲
-- ═════════════════════════════════════════════════════════════════════════════════════════

-- ── Close the outgoing term: last day served 2026-12-01 minus one ─────────────────────
SELECT essentials.vacate_office(
  'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid,
  DATE '2026-12-01',
  'Term ended 2026-11-30: successor elected 2026-11-03 takes office the 1st of the next month (NLV Charter Sec. 5.080(3)); cityofnorthlasvegas.com Ward 1 page names Esmeralda Villeda, read 2026-12-06 | CA_0541',
  'term_expired');

-- ── Seat the arrival ─────────────────────────────────────────────────────────────────────
SELECT essentials.seat_officeholder(
  'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid,
  '8d295b45-7e0d-4b0c-bc5a-112eea7fb26b'::uuid,
  DATE '2026-12-01',
  'Elected 2026-11-03 (city general election, Ward 1); took office 2026-12-01 under NLV Charter Sec. 5.080(3), "enter upon the discharge of their respective duties on the 1st day of the month next following their election"; cityofnorthlasvegas.com/our-city/city-council/ward-1 read 2026-12-06 | CA_0541',
  'elected',
  'day');

-- 🔴 seat_officeholder does NOT clear is_vacant; vacate_office set it a moment ago.
UPDATE essentials.offices
   SET is_vacant = false, vacant_since = NULL
 WHERE id = 'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid;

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
  SELECT count(*) INTO v_planned FROM nlv_plan;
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
  SELECT term_end, how_ended INTO v_end, v_how FROM essentials.office_terms WHERE id = '42012338-7da5-4c91-bf90-5415c6fc6d36'::uuid;
  IF v_end IS DISTINCT FROM DATE '2026-12-01' - 1 OR v_how IS DISTINCT FROM 'term_expired' THEN
    RAISE EXCEPTION 'CA_0541 post: outgoing term ends % (%), expected % (term_expired)', v_end, v_how, DATE '2026-12-01' - 1;
  END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms
   WHERE office_id = 'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid AND politician_id = '8d295b45-7e0d-4b0c-bc5a-112eea7fb26b'::uuid
     AND term_start = DATE '2026-12-01' AND term_end IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'CA_0541 post: % open term(s) for the arrival from 2026-12-01, expected 1', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms WHERE office_id = 'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid;
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0541 post: office carries % terms, expected 2', v_n; END IF;
  SELECT och.politician_id INTO v_cur FROM essentials.office_current_holder och WHERE och.office_id = 'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid;
  IF v_cur IS DISTINCT FROM '8d295b45-7e0d-4b0c-bc5a-112eea7fb26b'::uuid THEN
    RAISE EXCEPTION 'CA_0541 post: current holder is %, expected 8d295b45-7e0d-4b0c-bc5a-112eea7fb26b', v_cur;
  END IF;
  SELECT is_vacant INTO v_vac FROM essentials.offices WHERE id = 'de4949bd-f9b2-497e-8411-8978d4898ffc'::uuid;
  IF v_vac THEN RAISE EXCEPTION 'CA_0541 post: office still flagged vacant'; END IF;
  RAISE NOTICE 'CA_0541: Isaac E. Barrón closed at %, Esmeralda Villeda seated from 2026-12-01', DATE '2026-12-01' - 1;
END $$;

COMMIT;
