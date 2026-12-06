-- CA_0543_plano_isd_swap_place4_place5.sql
--
-- Plano ISD Board of Trustees (chamber a38bf383-beda-4fc5-85a2-92fe288fe772). Our data had Michael Cook in
-- Place 4 and Tarrah Lantz in Place 5. The district lists them the other way round. Both are current
-- trustees on the same 2023-2027 term, so the fix is to swap which office each term sits on. No date,
-- person or office row is created or deleted. Found by the duplicate-people review (PR #1853).
--
-- Slot CA_0543 reserved via `npm run steward --prefix backend -- slot CA` (author: Chris Andrews).
-- No migration runner exists; this file records SQL applied by hand (pure DML).
-- ✅ APPLIED to prod 2026-12-06 (approval: Chris Andrews) with scripts/apply-migration-file.mjs; every guard passed.
--
-- ─── SOURCE ───────────────────────────────────────────────────────────────────────────────
-- pisd.edu/about-our-district/board-of-trustees/trustee-profiles, read 2026-12-06 in a browser (innerText):
--   "Tarrah Lantz / Board Member, / Place 4 ~ 2023-2027"
--   "Michael Cook / Board Member, / Place 5 ~ 2023-2027"
-- The other five places on that page (Tyra 1, Johnson 2, Humphrey 3, Klein 6, Goodwin 7) match our data.
--
-- ─── PRIOR VALUES (recorded because this migration overwrites them) ─────────────────────────
--   term ed7f2960-965e-40b6-8af5-1b10e546eeac  Michael Cook  office_id = 6673f8ed-5f27-4654-ad51-9a95b0f600ba (Board Member, Place 4)
--   term 0890301e-a081-4b4d-bd5f-c7b57a9527d1  Tarrah Lantz  office_id = 33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c (Board Member, Place 5)
--   Both terms: term_start NULL, term_end NULL, start_precision 'unknown',
--     source 'backfill from essentials.offices.politician_id (ADR 0002 phase 2, migration 1459)'.
--   Deprecated snapshot politicians.office_id: Cook = 6673f8ed-5f27-4654-ad51-9a95b0f600ba, Lantz = 33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c.
--   Measured 2026-12-06. Neither office carries a race row.
--
-- ─── HOW ───────────────────────────────────────────────────────────────────────────────────
-- office_terms_no_overlap forbids two open terms on one office, so the two terms cannot be moved one
-- after the other. Lantz's term is deleted, Cook's is moved to Place 5, and Lantz's is re-inserted
-- with the SAME id and every column unchanged except office_id. Nothing references office_terms by
-- foreign key, and the table has no triggers (checked 2026-12-06). Each term's source gains a note.
--
-- ROLLBACK: run the same swap the other way.
-- IDEMPOTENT: every write is guarded on its pre-image; a re-run changes nothing and the gates pass.

BEGIN;

CREATE TEMP TABLE plano_plan (politician_id uuid, who text) ON COMMIT DROP;
INSERT INTO plano_plan VALUES ('388be49c-5449-4391-8863-2904fc9a9c71'::uuid, 'Michael Cook'), ('00777c1a-58df-4b34-9c1f-90c4e0a8bf33'::uuid, 'Tarrah Lantz');

-- ── Pre-check: either the prior state or the finished state, nothing else ─────────────────
DO $$
DECLARE v_cook uuid; v_lantz uuid; v_n int;
BEGIN
  SELECT office_id INTO v_cook  FROM essentials.office_terms WHERE id = 'ed7f2960-965e-40b6-8af5-1b10e546eeac'::uuid AND politician_id = '388be49c-5449-4391-8863-2904fc9a9c71'::uuid;
  SELECT office_id INTO v_lantz FROM essentials.office_terms WHERE id = '0890301e-a081-4b4d-bd5f-c7b57a9527d1'::uuid AND politician_id = '00777c1a-58df-4b34-9c1f-90c4e0a8bf33'::uuid;
  IF NOT ((v_cook = '6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid AND v_lantz = '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid) OR (v_cook = '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid AND v_lantz = '6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid)) THEN
    RAISE EXCEPTION 'CA_0543 pre: Cook term on %, Lantz term on % — neither the prior nor the finished state', v_cook, v_lantz;
  END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms WHERE office_id IN ('6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid, '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid);
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0543 pre: Places 4 and 5 carry % terms, expected 2', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.offices WHERE id IN ('6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid, '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid)
     AND chamber_id = 'a38bf383-beda-4fc5-85a2-92fe288fe772'::uuid
     AND title IN ('Board Member, Place 4', 'Board Member, Place 5');
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0543 pre: the two offices are not Plano ISD Places 4 and 5'; END IF;
END $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════
-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — moves Cook's and Lantz's open, undated terms between Place 4 and Place 5; neither office has a race.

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
   AND rc.politician_id IN (SELECT politician_id FROM plano_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲
-- ═════════════════════════════════════════════════════════════════════════════════════════

CREATE TEMP TABLE lantz_term ON COMMIT DROP AS
SELECT * FROM essentials.office_terms
 WHERE id = '0890301e-a081-4b4d-bd5f-c7b57a9527d1'::uuid AND office_id = '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid;   -- empty on a re-run

DELETE FROM essentials.office_terms
 WHERE id = '0890301e-a081-4b4d-bd5f-c7b57a9527d1'::uuid AND office_id = '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid;

UPDATE essentials.office_terms
   SET office_id = '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid,
       source    = source || ' | moved from Place 4 to Place 5: pisd.edu trustee profiles list "Michael Cook / Board Member, / Place 5 ~ 2023-2027", read 2026-12-06 | CA_0543'
 WHERE id = 'ed7f2960-965e-40b6-8af5-1b10e546eeac'::uuid AND office_id = '6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid;

INSERT INTO essentials.office_terms
  (id, office_id, politician_id, term_start, term_end, start_precision, how_started, how_ended, source, created_at)
SELECT id, '6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid, politician_id, term_start, term_end, start_precision, how_started, how_ended,
       source || ' | moved from Place 5 to Place 4: pisd.edu trustee profiles list "Tarrah Lantz / Board Member, / Place 4 ~ 2023-2027", read 2026-12-06 | CA_0543',
       created_at
  FROM lantz_term;

-- Deprecated snapshot column, kept in step (no foreign key; see backend/migrations/CLAUDE.md).
UPDATE essentials.politicians SET office_id = '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid WHERE id = '388be49c-5449-4391-8863-2904fc9a9c71'::uuid  AND office_id = '6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid;
UPDATE essentials.politicians SET office_id = '6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid WHERE id = '00777c1a-58df-4b34-9c1f-90c4e0a8bf33'::uuid AND office_id = '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid;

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
  SELECT count(*) INTO v_planned FROM plano_plan;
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

-- ── Post-verify ──────────────────────────────────────────────────────────────────────────
DO $$
DECLARE v4 uuid; v5 uuid; v_n int;
BEGIN
  SELECT och.politician_id INTO v4 FROM essentials.office_current_holder och WHERE och.office_id = '6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid;
  SELECT och.politician_id INTO v5 FROM essentials.office_current_holder och WHERE och.office_id = '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid;
  IF v4 IS DISTINCT FROM '00777c1a-58df-4b34-9c1f-90c4e0a8bf33'::uuid THEN RAISE EXCEPTION 'CA_0543 post: Place 4 holder is %, expected Tarrah Lantz', v4; END IF;
  IF v5 IS DISTINCT FROM '388be49c-5449-4391-8863-2904fc9a9c71'::uuid  THEN RAISE EXCEPTION 'CA_0543 post: Place 5 holder is %, expected Michael Cook', v5; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms
   WHERE id IN ('ed7f2960-965e-40b6-8af5-1b10e546eeac'::uuid, '0890301e-a081-4b4d-bd5f-c7b57a9527d1'::uuid) AND term_start IS NULL AND term_end IS NULL AND start_precision = 'unknown';
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0543 post: % of 2 terms kept their undated shape', v_n; END IF;
  SELECT count(*) INTO v_n FROM essentials.office_terms WHERE office_id IN ('6673f8ed-5f27-4654-ad51-9a95b0f600ba'::uuid, '33ea0aa5-7714-45c4-8b4a-a0ca5caa6c5c'::uuid);
  IF v_n <> 2 THEN RAISE EXCEPTION 'CA_0543 post: Places 4 and 5 carry % terms, expected 2', v_n; END IF;
  RAISE NOTICE 'CA_0543: Place 4 = Tarrah Lantz, Place 5 = Michael Cook';
END $$;

COMMIT;
