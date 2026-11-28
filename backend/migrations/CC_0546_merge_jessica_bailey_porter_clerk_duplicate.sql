-- CC_0546_merge_jessica_bailey_porter_clerk_duplicate.sql
-- CC_0546: merge the duplicate person row CC_0538 created for Porter County's clerk into the row that already existed for her.
--
-- WHY. CC_0538 (Porter County, 2026-11-28) created 4cc361ad-b8e0-5981-af6b-e30d4e8aee0d 'Jessica A. Bailey' for the
-- Porter County Circuit Court Clerk. Its namesake gate compared FULL names only, so it did not see the existing row
-- fcddc6fe-4ae7-4c22-970d-8022f59b4905 'Jessica Bailey' (source CA_0131), whose one race is the 2026 Indiana Comptroller
-- (Auditor of State) general, which she won. The widened gate (first + last name, added after CC_0540) found it on re-check.
-- SAME PERSON: baileyforindiana.com (her campaign site, rendered in Chrome 2026-11-28): "As Porter County Clerk, she
-- has spent two terms keeping records accurate ...", "Jessica spent two terms running the Porter County Clerk's office".
-- She stays clerk until her clerk term closes 2026-12-31 (CC_0538 queued Barbara Domer from 2027-01-01).
--
-- WHAT. Repoint the duplicate's one office_terms row (Porter clerk, term_end 2026-12-31) to the canonical row; add
-- 'Jessica A. Bailey' to the canonical row's alternate_names; record the merge in essentials.politician_merges; delete
-- the duplicate. Measured 2026-11-28: the duplicate holds 1 office_terms row and 0 rows in race_candidates,
-- politician_images, politician_contacts, politician_name_aliases, politician_id_bridge (not readable by ev_api; its FK blocks the delete), transparent_motivations.
-- politician_sources and inform.politician_answers; the preconditions re-assert that.
-- 🔴 OVERWRITTEN VALUE: fcddc6fe alternate_names was '{}' (empty) before this file.
-- STATUS: APPLIED to prod 2026-11-28. Dry run OK (guard: 2 planned, 1 with a race row, no drift), APPLIED. A
--   re-run now stops at its own precondition (the duplicate is gone), as intended. 🔴 APPLIED: do not regenerate
--   this file; a county change is a new migration.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0546_merge_jessica_bailey_porter_clerk_duplicate.sql
BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = 'fcddc6fe-4ae7-4c22-970d-8022f59b4905' AND full_name = 'Jessica Bailey' AND is_active;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0546 pre: canonical row is not an active Jessica Bailey'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d' AND full_name = 'Jessica A. Bailey' AND source LIKE '%CC_0538%';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0546 pre: duplicate row is not the CC_0538 Jessica A. Bailey (already merged?)'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
   WHERE t.politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d' AND o.title = 'Circuit Court Clerk' AND g.geo_id = '18127' AND g.state = 'IN';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0546 pre: the duplicate does not hold exactly the Porter clerk term'; END IF;
  SELECT (SELECT count(*) FROM essentials.office_terms WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
       + (SELECT count(*) FROM essentials.race_candidates WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
       + (SELECT count(*) FROM essentials.politician_images WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
       + (SELECT count(*) FROM essentials.politician_contacts WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
       + (SELECT count(*) FROM essentials.politician_name_aliases WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
       + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
       + (SELECT count(*) FROM inform.politician_answers WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
       + (SELECT count(*) FROM inform.evidence_items WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
       + (SELECT count(*) FROM inform.politician_context WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d')
    INTO n;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0546 pre: the duplicate holds % rows across the checked tables, expected exactly its 1 term', n; END IF;
END $$;

CREATE TEMP TABLE cc0546_plan ON COMMIT DROP AS
SELECT unnest(ARRAY['fcddc6fe-4ae7-4c22-970d-8022f59b4905', '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d']::uuid[]) AS politician_id;

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — moves one office_terms row (Porter County clerk) from the duplicate row to the canonical one; the canonical row's one race (2026 Indiana Comptroller) is for another office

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
   AND rc.politician_id IN (SELECT politician_id FROM cc0546_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲

UPDATE essentials.office_terms SET politician_id = 'fcddc6fe-4ae7-4c22-970d-8022f59b4905'
 WHERE politician_id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d';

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
  SELECT count(*) INTO v_planned FROM cc0546_plan;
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

UPDATE essentials.politicians SET alternate_names = array_append(alternate_names, 'Jessica A. Bailey')
 WHERE id = 'fcddc6fe-4ae7-4c22-970d-8022f59b4905' AND NOT ('Jessica A. Bailey' = ANY (alternate_names));

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, merged_at, evidence, moved)
VALUES ('4cc361ad-b8e0-5981-af6b-e30d4e8aee0d', 'fcddc6fe-4ae7-4c22-970d-8022f59b4905', 'Jessica A. Bailey', 'CC_0546', now(),
        'baileyforindiana.com: "As Porter County Clerk, she has spent two terms ..." (the 2026 Indiana Comptroller winner is the Porter County clerk)',
        jsonb_build_object('office_terms', 1));

DELETE FROM essentials.politicians WHERE id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d';

DO $$
DECLARE who text; nxt text; n int;
BEGIN
  SELECT p.full_name INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18127' AND g.state = 'IN'
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id LEFT JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE o.title = 'Circuit Court Clerk';
  IF who IS DISTINCT FROM 'Jessica Bailey' THEN RAISE EXCEPTION 'CC_0546 post: Porter clerk today is %, expected Jessica Bailey', who; END IF;
  SELECT p.full_name INTO nxt FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18127' AND g.state = 'IN'
    JOIN essentials.office_next_term ont ON ont.office_id = o.id JOIN essentials.politicians p ON p.id = ont.politician_id
   WHERE o.title = 'Circuit Court Clerk';
  IF nxt IS DISTINCT FROM 'Barbara Domer' THEN RAISE EXCEPTION 'CC_0546 post: Porter clerk from 2027 is %, expected Barbara Domer', nxt; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '4cc361ad-b8e0-5981-af6b-e30d4e8aee0d';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0546 post: duplicate still present'; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE politician_id = 'fcddc6fe-4ae7-4c22-970d-8022f59b4905';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0546 post: canonical row holds % races, expected its 1', n; END IF;
  RAISE NOTICE 'CC_0546 OK: Porter clerk now on the canonical Jessica Bailey row; duplicate retired';
END $$;

COMMIT;
