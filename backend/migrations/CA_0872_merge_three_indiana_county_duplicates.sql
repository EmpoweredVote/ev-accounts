-- CA_0872: Merge three duplicate person rows of Indiana county officials into the rows that hold their Season 3 results.
--
-- WHY. CC_0542, CC_0543 and CC_0544 wrote the winner of 2026-11-03 as a new person when the state's results page spelled the
-- name another way than the county's own page. Each pair is one person (data errors DE-480, DE-481, DE-482; evidence below,
-- and in essentials.politician_merges). A fourth pair, Scott Hawkins (DE-483), is NOT merged: no page read says outright that the
-- Clark County commissioner is the Jeffersonville council member.
--   Bartholomew County prosecutor:   e33c1e92 'Lindsey Holden'      -> 23211723 'Lindsey Holden-Kay'
--   Knox County auditor:             cb4ef7bd 'Lisa Clark - Benock' -> f0a9a6fe 'Lisa Clark-Benock'
--   Fayette County commissioner D1:  a6371156 'Kay Riker Peyton'    -> 9c5e4e2c 'Kay Riker-Peyton' (council member at large)
--
-- WHAT. For each pair: the 2027-01-01 office_terms row moves to the surviving row; the other spelling goes into alternate_names;
-- the merge is recorded; the duplicate is deleted. Holden only: one politician_images row and the two photo addresses move too,
-- and the surviving row takes the name 'Lindsey Holden', because the county's own page and the 2026 ballot use it now.
-- The duplicates hold nothing else: every politician column of the database was read on 2027-01-01.
-- Both terms of a re-elected person stay as two rows. The earlier one has no start date, so office_since shows none.
-- NOT CHANGED: Riker-Peyton's council term stays open. No page read says when the council seat was given up.
-- NO ROW of inform.* is written: answers, context and research outcomes already stand under the surviving ids (Season 1 is untouched).
--
-- 🔴 OVERWRITTEN VALUES:
--   office_terms.politician_id: 5743b447 was e33c1e92-94fa-5640-b329-fc4c3cc30f16; 9da75651 was cb4ef7bd-eddc-53da-b0bf-5786acff74af;
--     6fc7aa5d was a6371156-bf73-5c67-b47b-86c0d54bcc74.
--   politician_images b09ca5a2-ad58-5e5a-bf3c-c85a7c6b5859 politician_id was e33c1e92-94fa-5640-b329-fc4c3cc30f16.
--   23211723: full_name was 'Lindsey Holden-Kay', last_name was 'Holden-Kay', photo_custom_url and photo_origin_url were NULL.
--   alternate_names was '{}' (empty) on all three surviving rows.
--   Deleted rows, source column: e33c1e92 'Indiana Election Division, 2026 general (CC_0543, Bartholomew County IN)'; cb4ef7bd
--     'Indiana Election Division, 2026 general (CC_0544, Knox County IN)'; a6371156 'Indiana Election Division, 2026 general
--     (CC_0542, Fayette County IN)'. First and last names: Lindsey/Holden, Lisa/Benock, Kay/Peyton.
-- @profile-decision: no-newcomer — the same people keep their seats; only the duplicate rows go
-- Apply with: node scripts/apply-migration-file.mjs migrations/<file>
BEGIN;

CREATE TEMP TABLE merge3 (dup uuid, dup_name text, keep uuid, keep_name text, term_id uuid, office_id uuid, outcomes int, images int, evidence text) ON COMMIT DROP;
INSERT INTO merge3 VALUES
  ('e33c1e92-94fa-5640-b329-fc4c3cc30f16'::uuid, 'Lindsey Holden', '23211723-17ab-5459-acf0-e9cb2986a9e4'::uuid, 'Lindsey Holden-Kay', '5743b447-b953-4235-8cef-fd0c91672b9b'::uuid, '72437cb6-71c3-512a-bd70-2694ef7b28f1'::uuid, 12, 1, 'bartholomew.in.gov/index.php/prosecutor (county page, read 2027-01-01): "The current Prosecuting Attorney, Lindsey Holden, began serving as the Bartholomew County Prosecuting Attorney in January 2023"; in.gov/ipac/find-your-prosecutor (read 2027-01-01): "Bartholomew County) Prosecutor: Lindsey Holden-Kay"; The Republic, 2023-01-06, names the prosecutor who took office that month Lindsey Holden-Kay'),
  ('cb4ef7bd-eddc-53da-b0bf-5786acff74af'::uuid, 'Lisa Clark - Benock', 'f0a9a6fe-76ab-5d80-a02e-72b6b91afdca'::uuid, 'Lisa Clark-Benock', '9da75651-3e38-44ce-9cea-3e570134eadb'::uuid, 'a733ab49-e5af-5ada-a6be-c89972760290'::uuid, 12, 0, 'knoxcounty.in.gov/county-departments/auditor (county page, read 2027-01-01): "Lisa Clark-Benock Auditor"; Indiana Election Division, 2026-11-03: Knox County Auditor, Lisa Clark - Benock, unopposed. Same office, same county; the names differ only in the spaces around the hyphen'),
  ('a6371156-bf73-5c67-b47b-86c0d54bcc74'::uuid, 'Kay Riker Peyton', '9c5e4e2c-c243-5941-a882-16538e9cf45b'::uuid, 'Kay Riker-Peyton', '6fc7aa5d-102b-49ff-8e9b-761ca63af544'::uuid, 'b2865bce-c387-5e61-a597-4ae1b0800c00'::uuid, 13, 0, 'Own words as a candidate for commissioner, District 1, at the News-Examiner / TV3 forum of 2026-10-09 (transcript, tommyxtopher.substack.com/p/viral-local-indiana-candidates-no): "For the past 10 years, I’ve had the privilege of serving the people of Fayette County on County Council"; county council agenda of 2026-09-15 (co.fayette.in.us): "Kay Riker-Peyton / Council At Large / Term 1.1.2025-12.31.2028"');

CREATE TEMP TABLE merge3_plan ON COMMIT DROP AS
SELECT unnest(ARRAY['e33c1e92-94fa-5640-b329-fc4c3cc30f16','23211723-17ab-5459-acf0-e9cb2986a9e4','cb4ef7bd-eddc-53da-b0bf-5786acff74af','f0a9a6fe-76ab-5d80-a02e-72b6b91afdca','a6371156-bf73-5c67-b47b-86c0d54bcc74','9c5e4e2c-c243-5941-a882-16538e9cf45b']::uuid[]) AS politician_id;

DO $$
DECLARE r record; n int; m int;
BEGIN
  FOR r IN SELECT * FROM merge3 LOOP
    SELECT count(*) INTO n FROM essentials.politicians WHERE id = r.keep AND full_name = r.keep_name AND is_active AND coalesce(cardinality(alternate_names), 0) = 0;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0872 pre: surviving row % is not the expected active %', r.keep, r.keep_name; END IF;
    SELECT count(*) INTO n FROM essentials.politicians WHERE id = r.dup AND full_name = r.dup_name AND source LIKE 'Indiana Election Division, 2026 general (CC_054%';
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0872 pre: duplicate % is not the expected % (already merged?)', r.dup, r.dup_name; END IF;
    SELECT count(*), count(*) FILTER (WHERE id = r.term_id AND office_id = r.office_id AND term_start = DATE '2027-01-01' AND term_end IS NULL)
      INTO n, m FROM essentials.office_terms WHERE politician_id = r.dup;
    IF n <> 1 OR m <> 1 THEN RAISE EXCEPTION 'CA_0872 pre: % holds % terms, % of them the expected one', r.dup_name, n, m; END IF;
    SELECT count(*) INTO n FROM essentials.politician_images WHERE politician_id = r.dup;
    IF n <> r.images THEN RAISE EXCEPTION 'CA_0872 pre: % holds % images, expected %', r.dup_name, n, r.images; END IF;
    SELECT (SELECT count(*) FROM essentials.race_candidates WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.politician_contacts WHERE politician_id = r.dup)
         + (SELECT count(*) FROM essentials.politician_name_aliases WHERE politician_id = r.dup)
         + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id = r.dup)
         + (SELECT count(*) FROM inform.politician_answers WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.evidence_items WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.politician_context WHERE politician_id = r.dup)
         + (SELECT count(*) FROM inform.topic_research_outcomes WHERE politician_id = r.dup) INTO n;
    IF n <> 0 THEN RAISE EXCEPTION 'CA_0872 pre: % holds % rows that this file does not move', r.dup_name, n; END IF;
  END LOOP;
  SELECT count(*) INTO n FROM essentials.politician_images WHERE politician_id = '23211723-17ab-5459-acf0-e9cb2986a9e4';
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0872 pre: the surviving Holden row already has an image'; END IF;
END $$;

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — moves three 2027-01-01 office_terms rows from duplicate person rows to the surviving rows; none of the six people has a race row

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
   AND rc.politician_id IN (SELECT politician_id FROM merge3_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲

UPDATE essentials.office_terms t SET politician_id = m.keep FROM merge3 m WHERE t.id = m.term_id AND t.politician_id = m.dup;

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
  SELECT count(*) INTO v_planned FROM merge3_plan;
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

UPDATE essentials.politician_images i SET politician_id = m.keep FROM merge3 m WHERE i.politician_id = m.dup;

UPDATE essentials.politicians k
   SET alternate_names = ARRAY[CASE WHEN m.images = 1 THEN m.keep_name ELSE m.dup_name END],
       full_name = CASE WHEN m.images = 1 THEN d.full_name ELSE k.full_name END,
       last_name = CASE WHEN m.images = 1 THEN d.last_name ELSE k.last_name END,
       photo_custom_url = coalesce(k.photo_custom_url, d.photo_custom_url),
       photo_origin_url = coalesce(k.photo_origin_url, d.photo_origin_url)
  FROM merge3 m JOIN essentials.politicians d ON d.id = m.dup
 WHERE k.id = m.keep;

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, merged_at, evidence, moved)
SELECT dup, keep, dup_name, 'CA_0872', now(), evidence, jsonb_build_object('office_terms', 1, 'politician_images', images) FROM merge3;

DELETE FROM essentials.politicians p USING merge3 m WHERE p.id = m.dup;

DO $$
DECLARE r record; n int; who uuid;
BEGIN
  FOR r IN SELECT * FROM merge3 LOOP
    SELECT och.politician_id INTO who FROM essentials.office_current_holder och WHERE och.office_id = r.office_id;
    IF who IS DISTINCT FROM r.keep THEN RAISE EXCEPTION 'CA_0872 post: the seat of % is held by %', r.keep_name, who; END IF;
    SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = r.keep;
    IF n <> 2 THEN RAISE EXCEPTION 'CA_0872 post: % holds % terms, expected 2', r.keep_name, n; END IF;
    SELECT count(*) INTO n FROM essentials.politicians WHERE id = r.dup;
    IF n <> 0 THEN RAISE EXCEPTION 'CA_0872 post: duplicate % is still there', r.dup_name; END IF;
    SELECT count(*) INTO n FROM essentials.politician_merges WHERE retired_id = r.dup AND canonical_id = r.keep;
    IF n <> 1 THEN RAISE EXCEPTION 'CA_0872 post: no merge record for %', r.dup_name; END IF;
    SELECT count(*) INTO n FROM inform.topic_research_outcomes WHERE politician_id = r.keep;
    IF n <> r.outcomes THEN RAISE EXCEPTION 'CA_0872 post: % has % research outcomes, expected %', r.keep_name, n, r.outcomes; END IF;
  END LOOP;
  SELECT count(*) INTO n FROM essentials.politicians p JOIN essentials.politician_images i ON i.politician_id = p.id
   WHERE p.id = '23211723-17ab-5459-acf0-e9cb2986a9e4' AND p.full_name = 'Lindsey Holden' AND p.last_name = 'Holden'
     AND p.alternate_names = ARRAY['Lindsey Holden-Kay'] AND p.photo_custom_url = i.url;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0872 post: the surviving Holden row lacks its name, other name or photo'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE (id = 'f0a9a6fe-76ab-5d80-a02e-72b6b91afdca' AND full_name = 'Lisa Clark-Benock' AND alternate_names = ARRAY['Lisa Clark - Benock'])
     OR (id = '9c5e4e2c-c243-5941-a882-16538e9cf45b' AND full_name = 'Kay Riker-Peyton' AND alternate_names = ARRAY['Kay Riker Peyton']);
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0872 post: names of Clark-Benock or Riker-Peyton are not as expected'; END IF;
  RAISE NOTICE 'CA_0872 OK: three people merged';
END $$;

COMMIT;
