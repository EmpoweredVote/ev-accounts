-- CA_0873: Merge the duplicate person row of Scott Hawkins, Clark County IN commissioner, into the row that holds the council seat and the results.
--
-- WHY. CC_0543 wrote the winner of 2026-11-03 as a new person. CA_0872 left the pair alone because no page read said they are one
-- person. They are (data error DE-483): the county's campaign finance site keeps the 2026 commissioner reports under the council
-- filer, and the report filed 2026-04-17 gives the same phone number as the city's own council page (evidence below).
--   Clark County commissioner D3: 5b79e946 'Scott Hawkins' -> 856009a9 'Scott Hawkins' (Jeffersonville council member at large)
--
-- WHAT. The 2027-01-01 office_terms row moves to the surviving row; the merge is recorded; the duplicate is deleted.
-- The duplicate also holds one Season 3 draft research outcome (campaign-finance, 'no-stance'). The surviving row has the same
-- outcome for the same topic and season, so the duplicate's row is deleted. Every politician column of the database was read on 2027-01-02.
-- NOT CHANGED: the council term stays open. No page read says when the council seat was given up.
--
-- 🔴 OVERWRITTEN VALUES:
--   office_terms 750eab16: politician_id was 5b79e946-5a4b-5c9f-a54c-30ba0e230a1d.
--   Deleted inform.topic_research_outcomes row: (5b79e946-5a4b-5c9f-a54c-30ba0e230a1d, topic 92730f69-ae57-401c-8ad1-2d07834a895d,
--     season 7b3a066c-815d-43b2-a6a0-6a3029778075), outcome 'no-stance', researched_on 2027-01-01,
--     checked_by '{"stage5-nothing-found-script (step 64)"}', created_at 2027-01-01T19:39:55.135Z.
--   Deleted politicians row 5b79e946: full_name 'Scott Hawkins', first_name 'Scott', last_name 'Hawkins', is_active true, is_vacant
--     false, source 'Indiana Election Division, 2026 general (CC_0543, Clark County IN)', created_at 2026-11-28T20:51:13.550Z.
-- @profile-decision: no-newcomer — the same person keeps the seat; only the duplicate row goes
-- Apply with: node scripts/apply-migration-file.mjs migrations/<file>
BEGIN;

CREATE TEMP TABLE merge1_plan ON COMMIT DROP AS
SELECT unnest(ARRAY['5b79e946-5a4b-5c9f-a54c-30ba0e230a1d','856009a9-d2f9-4984-bbe9-76c261c72f94']::uuid[]) AS politician_id;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '856009a9-d2f9-4984-bbe9-76c261c72f94' AND full_name = 'Scott Hawkins' AND is_active AND source = 'indiana_discovery';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0873 pre: the surviving row is not the expected active Scott Hawkins'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d' AND full_name = 'Scott Hawkins' AND source LIKE 'Indiana Election Division, 2026 general (CC_0543%';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0873 pre: the duplicate is not the expected row (already merged?)'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0873 pre: the duplicate holds % terms, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = '750eab16-0b69-416a-a706-06e7dfa42ef9' AND politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d' AND office_id = 'a8dfa895-9a26-53cb-ac3b-24bf0c98e831' AND term_start = DATE '2027-01-01' AND term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0873 pre: the term of the duplicate is not the expected one'; END IF;
  SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0873 pre: the duplicate holds % research outcomes, expected 1', n; END IF;
  SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id IN ('5b79e946-5a4b-5c9f-a54c-30ba0e230a1d', '856009a9-d2f9-4984-bbe9-76c261c72f94')
     AND topic_id = '92730f69-ae57-401c-8ad1-2d07834a895d' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND outcome = 'no-stance';
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0873 pre: the two rows do not hold the same campaign-finance outcome'; END IF;
  SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id = '856009a9-d2f9-4984-bbe9-76c261c72f94';
  IF n <> 12 THEN RAISE EXCEPTION 'CA_0873 pre: the surviving row holds % research outcomes, expected 12', n; END IF;
  SELECT (SELECT count(*) FROM essentials.race_candidates WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d')
       + (SELECT count(*) FROM essentials.politician_images WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d')
       + (SELECT count(*) FROM essentials.politician_contacts WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d')
       + (SELECT count(*) FROM essentials.politician_name_aliases WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d')
       + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d')
       + (SELECT count(*) FROM inform.politician_answers WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d')
       + (SELECT count(*) FROM inform.evidence_items WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d')
       + (SELECT count(*) FROM inform.politician_context WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d') INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0873 pre: the duplicate holds % rows that this file does not move', n; END IF;
END $$;

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — moves one 2027-01-01 office_terms row from a duplicate person row to the surviving row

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
   AND rc.politician_id IN (SELECT politician_id FROM merge1_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲

UPDATE essentials.office_terms SET politician_id = '856009a9-d2f9-4984-bbe9-76c261c72f94' WHERE id = '750eab16-0b69-416a-a706-06e7dfa42ef9' AND politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d';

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
  SELECT count(*) INTO v_planned FROM merge1_plan;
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

DELETE FROM inform.topic_research_outcomes WHERE politician_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d' AND topic_id = '92730f69-ae57-401c-8ad1-2d07834a895d' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND outcome = 'no-stance';

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, merged_at, evidence, moved)
VALUES ('5b79e946-5a4b-5c9f-a54c-30ba0e230a1d', '856009a9-d2f9-4984-bbe9-76c261c72f94', 'Scott Hawkins', 'CA_0873', now(),
  'clarkcountyin.easyvotecampaignfinance.com (county campaign finance site, read 2027-01-02) keeps the 2026 commissioner reports under the filer "Hawkins, Scott - City Council"; the pre-primary report filed 2026-04-17 by Scott Allen Hawkins, Clark County Commissioner, District 3, gives the same committee phone number as the city lists for council member at large Scott Hawkins on cityofjeff.net/city-council (read 2027-01-02)',
  jsonb_build_object('office_terms', 1));

DELETE FROM essentials.politicians WHERE id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d';

DO $$
DECLARE n int; who uuid;
BEGIN
  SELECT och.politician_id INTO who FROM essentials.office_current_holder och WHERE och.office_id = 'a8dfa895-9a26-53cb-ac3b-24bf0c98e831';
  IF who IS DISTINCT FROM '856009a9-d2f9-4984-bbe9-76c261c72f94'::uuid THEN RAISE EXCEPTION 'CA_0873 post: the commissioner seat is held by %', who; END IF;
  SELECT och.politician_id INTO who FROM essentials.office_current_holder och WHERE och.office_id = '9befc33d-0b9e-4f68-a758-926fb4caa84b';
  IF who IS DISTINCT FROM '856009a9-d2f9-4984-bbe9-76c261c72f94'::uuid THEN RAISE EXCEPTION 'CA_0873 post: the council seat is held by %', who; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '856009a9-d2f9-4984-bbe9-76c261c72f94';
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0873 post: the surviving row holds % terms, expected 2', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0873 post: the duplicate is still there'; END IF;
  SELECT count(*) INTO n FROM essentials.politician_merges WHERE retired_id = '5b79e946-5a4b-5c9f-a54c-30ba0e230a1d' AND canonical_id = '856009a9-d2f9-4984-bbe9-76c261c72f94';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0873 post: no merge record'; END IF;
  SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id = '856009a9-d2f9-4984-bbe9-76c261c72f94';
  IF n <> 12 THEN RAISE EXCEPTION 'CA_0873 post: the surviving row has % research outcomes, expected 12', n; END IF;
  RAISE NOTICE 'CA_0873 OK: Scott Hawkins merged';
END $$;

COMMIT;
