-- CA_0875: J.D. Ford, part 2: move the Indiana Senate record onto the U.S. House record and retire the first.
--
-- WHY. J.D. Ford (U.S. House, Indiana District 5, from 2027-01-03; Indiana Senate District 29 until 2026-11-03) was stored twice (data errors
-- DE-177, DE-262). CA_0874 switched on the row with the House seat. This file finishes the merge.
--   retired   5e7e232c 'J.D. Ford'  (Senate term, Senate votes, Season 3 draft results)
--   surviving ad47de71 'J.D. Ford'  (House term, race row, photo, quotes, 11 answers of closed Season 1)
-- The row with the Season 1 answers survives, because a merge never edits a closed season. NO Season 1 row is written.
-- Same person: the race row of ad47de71 prints 'J.D. Ford'; its quotes come from Sen. J.D. Ford's own caucus releases
-- (indianasenatedemocrats.org); en.wikipedia.org/wiki/J._D._Ford: state senator for District 29 and representative-elect for the 5th district.
--
-- WHAT. 12 draft answers, 12 draft contexts, 13 evidence rows, 5 passages, 5 review rows, 13 research outcomes, 1 ended Senate term, 1 service
-- row, 1 LegiScan id, 1 campaign committee, 434 cosponsor rows and 3,793 votes move. Contexts and outcomes have child rows, so they are
-- copied, the children are repointed, and the old rows are deleted. Season 2 has no row of either.
-- Two corrections (DE-519): 'Jonathan Ford' was never a name of J.D. Ford (James David Ford). It comes from the committee of another former
-- state senator, Jon Ford, that the discovery sweep used to create ad47de71. So alternate_names loses it, and the link to 'Committee to
-- Elect Jon Ford' (Indiana 6503, 0 contributions stored) becomes 'disputed'. J.D. Ford's own committee is 'Friends to Elect JD Ford' (6499).
--
-- 🔴 OVERWRITTEN VALUES:
--   politician_id of every moved row was 5e7e232c-25e2-46ea-a511-4b9a7ab58b21 (answers, contexts, evidence, passages and
--     outcomes of Season 3 only; office_terms 632f0e15-7ebd-4469-8aa6-3c7277ca9bd3; legislative_service c42d0006-fc03-44d1-a276-dc76fd46c790;
--     legislative_politician_id_map d72ddda4-73a4-4e6e-af7d-661e880212aa; politician_sources 2cef6423-d1f6-46c7-8464-044e14af624a).
--   ad47de71 alternate_names was '{"Jonathan Ford"}'.
--   politician_sources fdeabff2-82ab-48f2-ba16-46900dcb9be0: research_status was 'confirmed'; notes were
--     'Auto-discovered from Indiana 2024 contribution data. Committee: Committee to Elect Jon Ford. Office type unknown — needs manual assignment.'
--   Deleted politician_images 9edbe930-58fe-4681-9ed9-7cd9e7b95220 (type default, license 'OFFICIAL chamber (iga.in.gov) (iga)', file
--     politician_photos/5e7e232c-25e2-46ea-a511-4b9a7ab58b21-headshot.jpg, which stays in storage).
--   Deleted politicians row 5e7e232c: external_id -1332129, first_name 'J.D.', last_name 'Ford', is_active true, source 'Indiana General
--     Assembly member list, https://iga.in.gov/api/getLegislators?session_lpid=session_2026', photo_origin_url
--     'https://iga.in.gov/legislative/2026/legislators/legislator_jd_ford_1', created_at 2026-09-10T15:33:16.418Z.
-- @profile-decision: no-newcomer — the same person keeps the seat; only the duplicate row goes
-- Apply with: node scripts/apply-migration-file.mjs migrations/<file>
BEGIN;

CREATE TEMP TABLE merge1_plan ON COMMIT DROP AS
SELECT unnest(ARRAY['5e7e232c-25e2-46ea-a511-4b9a7ab58b21','ad47de71-253c-4710-976e-1d57b7787cae']::uuid[]) AS politician_id;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE (id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND full_name = 'J.D. Ford' AND is_active)
     OR (id = 'ad47de71-253c-4710-976e-1d57b7787cae' AND full_name = 'J.D. Ford' AND is_active AND alternate_names = ARRAY['Jonathan Ford']);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0875 pre: the two rows are not the expected J.D. Ford rows'; END IF;
  SELECT count(*) INTO n FROM inform.politician_answers WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 12 THEN RAISE EXCEPTION 'CA_0875 pre: inform.politician_answers holds % rows of the retired row, expected 12', n; END IF;
  SELECT count(*) INTO n FROM inform.politician_context WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 12 THEN RAISE EXCEPTION 'CA_0875 pre: inform.politician_context holds % rows of the retired row, expected 12', n; END IF;
  SELECT count(*) INTO n FROM inform.politician_context_evidence WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 13 THEN RAISE EXCEPTION 'CA_0875 pre: inform.politician_context_evidence holds % rows of the retired row, expected 13', n; END IF;
  SELECT count(*) INTO n FROM inform.own_words_passages WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0875 pre: inform.own_words_passages holds % rows of the retired row, expected 5', n; END IF;
  SELECT count(*) INTO n FROM inform.stance_research_review WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0875 pre: inform.stance_research_review holds % rows of the retired row, expected 5', n; END IF;
  SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 13 THEN RAISE EXCEPTION 'CA_0875 pre: inform.topic_research_outcomes holds % rows of the retired row, expected 13', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_politician_id_map WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.legislative_politician_id_map holds % rows of the retired row, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_service WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.legislative_service holds % rows of the retired row, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.office_terms holds % rows of the retired row, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.politician_images WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.politician_images holds % rows of the retired row, expected 1', n; END IF;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources WHERE essentials_politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 pre: transparent_motivations.politician_sources holds % rows of the retired row, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_votes WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 3793 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.legislative_votes holds % rows of the retired row, expected 3793', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_bill_cosponsors WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 434 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.legislative_bill_cosponsors holds % rows of the retired row, expected 434', n; END IF;
  SELECT count(*) INTO n FROM essentials.quotes WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.quotes holds % rows of the retired row, expected 0', n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.race_candidates holds % rows of the retired row, expected 0', n; END IF;
  SELECT count(*) INTO n FROM inform.evidence_items WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 pre: inform.evidence_items holds % rows of the retired row, expected 0', n; END IF;
  SELECT count(*) INTO n FROM essentials.politician_contacts WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.politician_contacts holds % rows of the retired row, expected 0', n; END IF;
  SELECT count(*) INTO n FROM essentials.politician_name_aliases WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 pre: essentials.politician_name_aliases holds % rows of the retired row, expected 0', n; END IF;
  SELECT count(*) INTO n FROM inform.politician_answers WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND season_id <> '7b3a066c-815d-43b2-a6a0-6a3029778075';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 pre: the retired row holds % answers outside the Season 3 draft', n; END IF;
  SELECT count(*) INTO n FROM inform.seasons WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 pre: Season 3 is not a draft any more'; END IF;
  SELECT count(*) INTO n FROM inform.politician_answers WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' AND season_id = '2d5d67d1-2a2a-4c73-88bb-3c2e3e33cba3';
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0875 pre: the surviving row holds % Season 1 answers, expected 11', n; END IF;
  SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 pre: the surviving row already holds % outcomes', n; END IF;
END $$;

CREATE TEMP TABLE ford_before ON COMMIT DROP AS
SELECT 'answers' AS what, md5(string_agg(concat_ws('|', topic_id, season_id, value, topic_revision_id, editor_id, created_at, updated_at), ';' ORDER BY season_id, topic_id)) AS fp
  FROM inform.politician_answers WHERE politician_id IN ('5e7e232c-25e2-46ea-a511-4b9a7ab58b21', 'ad47de71-253c-4710-976e-1d57b7787cae')
UNION ALL SELECT 'context', md5(string_agg(concat_ws('|', topic_id, season_id, reasoning, sources::text, topic_revision_id, editor_id, created_at, updated_at, evidence_tier, summary_sha256), ';' ORDER BY season_id, topic_id))
  FROM inform.politician_context WHERE politician_id IN ('5e7e232c-25e2-46ea-a511-4b9a7ab58b21', 'ad47de71-253c-4710-976e-1d57b7787cae')
UNION ALL SELECT 'outcomes', md5(string_agg(concat_ws('|', topic_id, season_id, outcome, researched_on, checked_by::text, created_at), ';' ORDER BY season_id, topic_id))
  FROM inform.topic_research_outcomes WHERE politician_id IN ('5e7e232c-25e2-46ea-a511-4b9a7ab58b21', 'ad47de71-253c-4710-976e-1d57b7787cae');

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — moves one ended Indiana Senate office_terms row from the retired person row to the surviving row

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

UPDATE essentials.office_terms SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE id = '632f0e15-7ebd-4469-8aa6-3c7277ca9bd3' AND politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';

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

UPDATE inform.politician_answers SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';

INSERT INTO inform.politician_context (politician_id, topic_id, reasoning, sources, season_id, topic_revision_id, editor_id, created_at, updated_at, evidence_tier, summary_sha256)
SELECT 'ad47de71-253c-4710-976e-1d57b7787cae', topic_id, reasoning, sources, season_id, topic_revision_id, editor_id, created_at, updated_at, evidence_tier, summary_sha256 FROM inform.politician_context WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';
UPDATE inform.politician_context_evidence SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';
DELETE FROM inform.politician_context WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';

INSERT INTO inform.topic_research_outcomes (politician_id, topic_id, season_id, outcome, researched_on, checked_by, created_at)
SELECT 'ad47de71-253c-4710-976e-1d57b7787cae', topic_id, season_id, outcome, researched_on, checked_by, created_at FROM inform.topic_research_outcomes WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';
UPDATE inform.own_words_passages SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';
DELETE FROM inform.topic_research_outcomes WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21' AND season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075';

UPDATE inform.stance_research_review SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
UPDATE essentials.legislative_politician_id_map SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
UPDATE essentials.legislative_service SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
UPDATE essentials.legislative_bill_cosponsors SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
UPDATE essentials.legislative_votes SET politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';

UPDATE transparent_motivations.politician_sources SET essentials_politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae', updated_at = now(),
       notes = notes || E'\nCA_0875 (2027-01-02): moved with the merge of the two J.D. Ford rows.'
 WHERE id = '2cef6423-d1f6-46c7-8464-044e14af624a' AND essentials_politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
UPDATE transparent_motivations.politician_sources SET research_status = 'disputed', updated_at = now(),
       notes = notes || E'\nCA_0875 (2027-01-02): not J.D. Ford''s committee. It names Jon Ford, another former state senator, who has no row here.'
 WHERE id = 'fdeabff2-82ab-48f2-ba16-46900dcb9be0' AND essentials_politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae' AND research_status = 'confirmed';

DELETE FROM essentials.politician_images WHERE id = '9edbe930-58fe-4681-9ed9-7cd9e7b95220' AND politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
UPDATE essentials.politicians SET alternate_names = '{}' WHERE id = 'ad47de71-253c-4710-976e-1d57b7787cae';

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, merged_at, evidence, moved)
VALUES ('5e7e232c-25e2-46ea-a511-4b9a7ab58b21', 'ad47de71-253c-4710-976e-1d57b7787cae', 'J.D. Ford', 'CA_0875', now(),
  'The race row of ad47de71 (U.S. House, Indiana District 5, 2026-11-03, won) prints J.D. Ford, and its quotes come from the releases of state Sen. J.D. Ford (indianasenatedemocrats.org); en.wikipedia.org/wiki/J._D._Ford (read 2027-01-02): state senator for District 29 from 2018 and representative-elect for the 5th congressional district',
  jsonb_build_object('politician_answers', 12, 'politician_context', 12, 'politician_context_evidence', 13, 'own_words_passages', 5, 'stance_research_review', 5,
    'topic_research_outcomes', 13, 'office_terms', 1, 'legislative_service', 1, 'legislative_politician_id_map', 1, 'politician_sources', 1,
    'legislative_bill_cosponsors', 434, 'legislative_votes', 3793));

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.politician_answers WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: inform.politician_answers still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM inform.politician_context WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: inform.politician_context still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM inform.politician_context_evidence WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: inform.politician_context_evidence still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM inform.own_words_passages WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: inform.own_words_passages still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM inform.stance_research_review WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: inform.stance_research_review still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: inform.topic_research_outcomes still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_politician_id_map WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.legislative_politician_id_map still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_service WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.legislative_service still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.office_terms still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.politician_images WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.politician_images still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources WHERE essentials_politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: transparent_motivations.politician_sources still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_votes WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.legislative_votes still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_bill_cosponsors WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.legislative_bill_cosponsors still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.quotes WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.quotes still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.race_candidates still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM inform.evidence_items WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: inform.evidence_items still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.politician_contacts WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.politician_contacts still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM essentials.politician_name_aliases WHERE politician_id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0875 post: essentials.politician_name_aliases still holds % rows of the retired row', n; END IF;
  SELECT count(*) INTO n FROM inform.politician_answers WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 23 THEN RAISE EXCEPTION 'CA_0875 post: inform.politician_answers holds % rows of J.D. Ford, expected 23', n; END IF;
  SELECT count(*) INTO n FROM inform.politician_context WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 23 THEN RAISE EXCEPTION 'CA_0875 post: inform.politician_context holds % rows of J.D. Ford, expected 23', n; END IF;
  SELECT count(*) INTO n FROM inform.politician_context_evidence WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 13 THEN RAISE EXCEPTION 'CA_0875 post: inform.politician_context_evidence holds % rows of J.D. Ford, expected 13', n; END IF;
  SELECT count(*) INTO n FROM inform.own_words_passages WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0875 post: inform.own_words_passages holds % rows of J.D. Ford, expected 5', n; END IF;
  SELECT count(*) INTO n FROM inform.stance_research_review WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0875 post: inform.stance_research_review holds % rows of J.D. Ford, expected 5', n; END IF;
  SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 13 THEN RAISE EXCEPTION 'CA_0875 post: inform.topic_research_outcomes holds % rows of J.D. Ford, expected 13', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_service WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 post: essentials.legislative_service holds % rows of J.D. Ford, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0875 post: essentials.office_terms holds % rows of J.D. Ford, expected 2', n; END IF;
  SELECT count(*) INTO n FROM essentials.politician_images WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 post: essentials.politician_images holds % rows of J.D. Ford, expected 1', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_votes WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 3793 THEN RAISE EXCEPTION 'CA_0875 post: essentials.legislative_votes holds % rows of J.D. Ford, expected 3793', n; END IF;
  SELECT count(*) INTO n FROM essentials.legislative_bill_cosponsors WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 434 THEN RAISE EXCEPTION 'CA_0875 post: essentials.legislative_bill_cosponsors holds % rows of J.D. Ford, expected 434', n; END IF;
  SELECT count(*) INTO n FROM essentials.quotes WHERE politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae';
  IF n <> 11 THEN RAISE EXCEPTION 'CA_0875 post: essentials.quotes holds % rows of J.D. Ford, expected 11', n; END IF;
  SELECT count(*) INTO n FROM (SELECT 'answers' AS what, md5(string_agg(concat_ws('|', topic_id, season_id, value, topic_revision_id, editor_id, created_at, updated_at), ';' ORDER BY season_id, topic_id)) AS fp
  FROM inform.politician_answers WHERE politician_id IN ('5e7e232c-25e2-46ea-a511-4b9a7ab58b21', 'ad47de71-253c-4710-976e-1d57b7787cae')
UNION ALL SELECT 'context', md5(string_agg(concat_ws('|', topic_id, season_id, reasoning, sources::text, topic_revision_id, editor_id, created_at, updated_at, evidence_tier, summary_sha256), ';' ORDER BY season_id, topic_id))
  FROM inform.politician_context WHERE politician_id IN ('5e7e232c-25e2-46ea-a511-4b9a7ab58b21', 'ad47de71-253c-4710-976e-1d57b7787cae')
UNION ALL SELECT 'outcomes', md5(string_agg(concat_ws('|', topic_id, season_id, outcome, researched_on, checked_by::text, created_at), ';' ORDER BY season_id, topic_id))
  FROM inform.topic_research_outcomes WHERE politician_id IN ('5e7e232c-25e2-46ea-a511-4b9a7ab58b21', 'ad47de71-253c-4710-976e-1d57b7787cae')) a JOIN ford_before b USING (what) WHERE a.fp = b.fp;
  IF n <> 3 THEN RAISE EXCEPTION 'CA_0875 post: answers, contexts or outcomes changed in content (% of 3 match)', n; END IF;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources WHERE essentials_politician_id = 'ad47de71-253c-4710-976e-1d57b7787cae'
     AND ((id = '2cef6423-d1f6-46c7-8464-044e14af624a' AND research_status = 'confirmed') OR (id = 'fdeabff2-82ab-48f2-ba16-46900dcb9be0' AND research_status = 'disputed'));
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0875 post: the committee links are not as expected'; END IF;
END $$;

DELETE FROM essentials.politicians WHERE id = '5e7e232c-25e2-46ea-a511-4b9a7ab58b21';

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE last_name = 'Ford' AND full_name = 'J.D. Ford';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0875 post: % rows are named J.D. Ford, expected 1', n; END IF;
  RAISE NOTICE 'CA_0875 OK: J.D. Ford is one record';
END $$;

COMMIT;
