-- CC_0549_in_county_duplicate_people_fixes.sql
-- CC_0549: two person-row defects the Indiana county seeding (CC_0540, CC_0542) made, found by check:duplicate-people
-- on the first master run after PR #1633 merged (2026-11-29). One merge, one split.
--
-- 1. ST. JOSEPH — ONE MAN, TWO ROWS. CC_0540 seated the sheriff holder as 2edd824f-b9a9-5cce-b23d-18936f071500 'William Redman'
--    (alternate_names {'Bill Redman'}) and the 2026 commissioner D1 winner as 29f6f2ba-1142-5ae5-9382-3dc781646eee 'Bill Redman'.
--    SAME PERSON: WVPE, 2026-01-29, "Redman hopes to challenge Baxmeyer for commissioner seat" (read 2026-11-29):
--    "Democratic St. Joseph County Sheriff Bill Redman today announced he'll run for county commissioner ... On
--    Thursday Redman filed his candidacy for the county commissioner 1st District seat held by Republican Commissioners
--    President Carl Baxmeyer", and "Redman is in the final year of his second term as sheriff". The state's 2026 result
--    (CC_0540's term source): "Bill Redman 16,748, Carl H. Baxmeyer 11,927".
--    WHAT: repoint the duplicate's one office_terms row (commissioner D1 from 2027-01-01) to the canonical row, record
--    the merge in essentials.politician_merges, delete the duplicate. Measured 2026-11-29: the duplicate holds 1
--    office_terms row and 0 rows in race_candidates, politician_images, politician_contacts, politician_name_aliases,
--    transparent_motivations.politician_sources, inform.politician_answers / evidence_items / politician_context.
--
-- 2. DELAWARE — TWO MEN, ONE ROW. CC_0542 seated BOTH 2026 winners named David Williams on 2a7dc23a-34be-5633-a690-8fde1077f727:
--    council D1 (term fe6e2cb0-f23f-4b31-abe5-c8b42c0affd9) and sheriff (term 6c621cd4-436b-4a8f-b213-e733463361d6), both from 2027-01-01.
--    DIFFERENT PEOPLE: the Indiana Election Division 2026 general results (data/in-county-deep-dive/enr/2026/
--    OffCatC_1034.json and OffCatC_1046.json): "Delaware County Council, District 1" — David Williams, PARTY "R",
--    3,520 votes; "Delaware County Sheriff" — David Williams, PARTY "D", 16,754 votes. Different parties on one ballot.
--    WHAT: create 0b37fd1e-30be-419e-8633-38ea12cf598b 'David Williams' for the sheriff-elect and repoint the sheriff term to it. The
--    existing row keeps council D1. Which of the two keeps the old id is arbitrary; nothing else references it (0 rows
--    in the tables listed above, measured 2026-11-29).
--
-- CAUSE (fixed in data/in-county-deep-dive/gen-migration.mjs in this change): person matching was one-way (a new
-- name was not compared with its own alternates), and any two matching names in a county became one person even when
-- both were 2026 winners. Controls: the fixed generator now stops on Delaware's two winners, and St. Joseph yields one
-- Redman row.
-- 🔴 OVERWRITTEN VALUES: office_terms 6c621cd4-436b-4a8f-b213-e733463361d6.politician_id was 2a7dc23a-34be-5633-a690-8fde1077f727; office_terms row for
--    St. Joseph commissioner D1 had politician_id 29f6f2ba-1142-5ae5-9382-3dc781646eee. Nothing else is updated; one row is deleted (the duplicate).
BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '2edd824f-b9a9-5cce-b23d-18936f071500' AND full_name = 'William Redman' AND is_active AND 'Bill Redman' = ANY (alternate_names);
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: canonical row is not the active William Redman (alt Bill Redman)'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '29f6f2ba-1142-5ae5-9382-3dc781646eee' AND full_name = 'Bill Redman' AND source LIKE '%CC_0540%';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: duplicate is not the CC_0540 Bill Redman (already merged?)'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
   WHERE t.politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee' AND o.title = 'Commission - District 1' AND g.geo_id = '18141' AND g.state = 'IN' AND t.term_start = DATE '2027-01-01';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: the duplicate does not hold exactly the St. Joseph commissioner D1 term from 2027'; END IF;
  SELECT (SELECT count(*) FROM essentials.office_terms WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
       + (SELECT count(*) FROM essentials.race_candidates WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
       + (SELECT count(*) FROM essentials.politician_images WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
       + (SELECT count(*) FROM essentials.politician_contacts WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
       + (SELECT count(*) FROM essentials.politician_name_aliases WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
       + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
       + (SELECT count(*) FROM inform.politician_answers WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
       + (SELECT count(*) FROM inform.evidence_items WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
       + (SELECT count(*) FROM inform.politician_context WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee')
    INTO n;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: the Redman duplicate holds % rows across the checked tables, expected its 1 term', n; END IF;

  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '2a7dc23a-34be-5633-a690-8fde1077f727' AND full_name = 'David Williams' AND source LIKE '%CC_0542%';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: 2a7dc23a-34be-5633-a690-8fde1077f727 is not the CC_0542 David Williams'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
   WHERE t.politician_id = '2a7dc23a-34be-5633-a690-8fde1077f727' AND g.geo_id = '18035' AND g.state = 'IN' AND t.term_start = DATE '2027-01-01'
     AND ((t.id = '6c621cd4-436b-4a8f-b213-e733463361d6' AND o.title = 'Sheriff') OR (t.id = 'fe6e2cb0-f23f-4b31-abe5-c8b42c0affd9' AND o.title = 'Council - District 1'));
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0549 pre: David Williams does not hold exactly the Delaware sheriff and council D1 terms (% found)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '2a7dc23a-34be-5633-a690-8fde1077f727';
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0549 pre: David Williams holds % terms, expected 2', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '0b37fd1e-30be-419e-8633-38ea12cf598b';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0549 pre: the new David Williams row already exists'; END IF;
END $$;

CREATE TEMP TABLE cc0549_plan ON COMMIT DROP AS
SELECT unnest(ARRAY['2edd824f-b9a9-5cce-b23d-18936f071500', '29f6f2ba-1142-5ae5-9382-3dc781646eee', '2a7dc23a-34be-5633-a690-8fde1077f727']::uuid[]) AS politician_id;

-- A DIFFERENT person who shares the name: the Democrat elected Delaware County sheriff, not the Republican elected to its
-- council D1 (2a7dc23a), the Escambia County FL school board member (02ff3b3f) or the 2026 Virginia U.S. Senate candidate (7c6be1d8).
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, alternate_names, is_active, source)
VALUES ('0b37fd1e-30be-419e-8633-38ea12cf598b', 'David Williams', 'David', 'Williams', ARRAY[]::text[], true,
        'Indiana Election Division, 2026 general: Delaware County Sheriff, David Williams (D) 16,754 — a different person from the Republican David Williams elected to Delaware County Council District 1 (CC_0549, Delaware County IN)');

-- ▼▼ BLOCK A — PASTE BEFORE YOUR FIRST WRITE TO essentials.office_terms ▼▼

-- @incumbency-decision: gated — moves two 2027-01-01 office_terms rows between person rows (St. Joseph commissioner D1 to the canonical Redman row; Delaware sheriff to a new David Williams row); none of the four people has a race row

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
   AND rc.politician_id IN (SELECT politician_id FROM cc0549_plan);

-- 🔴 `o2` IS THE SCRIPT'S OWN ALIAS AND IT IS A TRAP. Never write `o2.politician_id` anywhere near
-- this block. `check:occupancy` reads `o<digits>.politician_id` as the dropped essentials.offices
-- column — that is the repo's offices alias convention — and CC_0394 turned the "static guards" job
-- red on exactly that. Here `o2` is only ever read for `chamber_id`, which is safe. Rename it to
-- something not starting with `o` if you need any other column off it.

-- ▲▲ END OF BLOCK A ▲▲

UPDATE essentials.office_terms SET politician_id = '2edd824f-b9a9-5cce-b23d-18936f071500' WHERE politician_id = '29f6f2ba-1142-5ae5-9382-3dc781646eee';
UPDATE essentials.office_terms SET politician_id = '0b37fd1e-30be-419e-8633-38ea12cf598b' WHERE id = '6c621cd4-436b-4a8f-b213-e733463361d6' AND politician_id = '2a7dc23a-34be-5633-a690-8fde1077f727';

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
  SELECT count(*) INTO v_planned FROM cc0549_plan;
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

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, merged_at, evidence, moved)
VALUES ('29f6f2ba-1142-5ae5-9382-3dc781646eee', '2edd824f-b9a9-5cce-b23d-18936f071500', 'Bill Redman', 'CC_0549', now(),
        'WVPE 2026-01-29: "Democratic St. Joseph County Sheriff Bill Redman ... filed his candidacy for the county commissioner 1st District seat held by ... Carl Baxmeyer"; the 2026 D1 result is Bill Redman over Carl H. Baxmeyer',
        jsonb_build_object('office_terms', 1));

DELETE FROM essentials.politicians WHERE id = '29f6f2ba-1142-5ae5-9382-3dc781646eee';

DO $$
DECLARE who text; n int;
BEGIN
  SELECT p.id::text INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18141' AND g.state = 'IN'
    JOIN essentials.office_next_term ont ON ont.office_id = o.id JOIN essentials.politicians p ON p.id = ont.politician_id
   WHERE o.title = 'Commission - District 1';
  IF who IS DISTINCT FROM '2edd824f-b9a9-5cce-b23d-18936f071500' THEN RAISE EXCEPTION 'CC_0549 post: St. Joseph commissioner D1 from 2027 is %, expected the William Redman row', who; END IF;
  SELECT p.id::text INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18141' AND g.state = 'IN'
    JOIN essentials.office_current_holder och ON och.office_id = o.id JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE o.title = 'Sheriff';
  IF who IS DISTINCT FROM '2edd824f-b9a9-5cce-b23d-18936f071500' THEN RAISE EXCEPTION 'CC_0549 post: St. Joseph sheriff today is %, expected the William Redman row', who; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '29f6f2ba-1142-5ae5-9382-3dc781646eee';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0549 post: Redman duplicate still present'; END IF;

  SELECT p.id::text INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18035' AND g.state = 'IN'
    JOIN essentials.office_next_term ont ON ont.office_id = o.id JOIN essentials.politicians p ON p.id = ont.politician_id
   WHERE o.title = 'Sheriff';
  IF who IS DISTINCT FROM '0b37fd1e-30be-419e-8633-38ea12cf598b' THEN RAISE EXCEPTION 'CC_0549 post: Delaware sheriff from 2027 is %, expected the new David Williams row', who; END IF;
  SELECT p.id::text INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18035' AND g.state = 'IN'
    JOIN essentials.office_next_term ont ON ont.office_id = o.id JOIN essentials.politicians p ON p.id = ont.politician_id
   WHERE o.title = 'Council - District 1';
  IF who IS DISTINCT FROM '2a7dc23a-34be-5633-a690-8fde1077f727' THEN RAISE EXCEPTION 'CC_0549 post: Delaware council D1 from 2027 is %, expected the original David Williams row', who; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id IN ('2a7dc23a-34be-5633-a690-8fde1077f727', '0b37fd1e-30be-419e-8633-38ea12cf598b');
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0549 post: the two David Williams rows hold % terms, expected 1 each', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '0b37fd1e-30be-419e-8633-38ea12cf598b';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 post: new David Williams row holds % terms, expected 1', n; END IF;
  RAISE NOTICE 'CC_0549 OK: Redman rows merged (sheriff to 2026, commissioner D1 from 2027 on one row); Delaware sheriff-elect David Williams split from the council D1 David Williams';
END $$;

COMMIT;
