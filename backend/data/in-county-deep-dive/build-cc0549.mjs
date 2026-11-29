// build-cc0549.mjs — assemble CC_0549 from its hand-written body and the repo's incumbency-guard template blocks
// (copied character-identical, as the template requires). Run from backend/: node data/in-county-deep-dive/build-cc0549.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const T = readFileSync('migrations/_templates/office_terms_incumbency_guard.sql', 'utf8').split('\n');
const block = (a, b) => T.slice(T.findIndex((l) => l.includes(a)), T.findIndex((l) => l.includes(b)) + 1).join('\n');
const A = block('▼▼ BLOCK A', '▲▲ END OF BLOCK A').replace(
  /-- @incumbency-decision: gated — REPLACE THIS[^\n]*/,
  '-- @incumbency-decision: gated — moves two 2027-01-01 office_terms rows between person rows (St. Joseph commissioner D1 to the canonical Redman row; Delaware sheriff to a new David Williams row); none of the four people has a race row').replace(/my_plan/g, 'cc0549_plan');
const B = block('▼▼ BLOCK B', '▲▲ END OF BLOCK B').replace(/my_plan/g, 'cc0549_plan').replace(/\s+-- ⚠ REPLACE with your plan table/g, '');
const A2 = A.replace(/\s+-- ⚠ REPLACE with your plan table/g, '');
if (/REPLACE|my_plan/.test(A2 + B)) throw new Error('template placeholders left in');

const KEEP = '2edd824f-b9a9-5cce-b23d-18936f071500';   // William Redman (alt Bill Redman), sheriff to 2026-12-31
const DUP = '29f6f2ba-1142-5ae5-9382-3dc781646eee';    // Bill Redman, commissioner D1 from 2027-01-01 (CC_0540)
const DW = '2a7dc23a-34be-5633-a690-8fde1077f727';     // David Williams (CC_0542): keeps council D1 (R)
const DW2 = '0b37fd1e-30be-419e-8633-38ea12cf598b';    // NEW: David Williams, sheriff from 2027-01-01 (D)
const SHERIFF_TERM = '6c621cd4-436b-4a8f-b213-e733463361d6';
const COUNCIL_TERM = 'fe6e2cb0-f23f-4b31-abe5-c8b42c0affd9';

const sql = `-- CC_0549_in_county_duplicate_people_fixes.sql
-- CC_0549: two person-row defects the Indiana county seeding (CC_0540, CC_0542) made, found by check:duplicate-people
-- on the first master run after PR #1633 merged (2026-11-29). One merge, one split.
--
-- 1. ST. JOSEPH — ONE MAN, TWO ROWS. CC_0540 seated the sheriff holder as ${KEEP} 'William Redman'
--    (alternate_names {'Bill Redman'}) and the 2026 commissioner D1 winner as ${DUP} 'Bill Redman'.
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
-- 2. DELAWARE — TWO MEN, ONE ROW. CC_0542 seated BOTH 2026 winners named David Williams on ${DW}:
--    council D1 (term ${COUNCIL_TERM}) and sheriff (term ${SHERIFF_TERM}), both from 2027-01-01.
--    DIFFERENT PEOPLE: the Indiana Election Division 2026 general results (data/in-county-deep-dive/enr/2026/
--    OffCatC_1034.json and OffCatC_1046.json): "Delaware County Council, District 1" — David Williams, PARTY "R",
--    3,520 votes; "Delaware County Sheriff" — David Williams, PARTY "D", 16,754 votes. Different parties on one ballot.
--    WHAT: create ${DW2} 'David Williams' for the sheriff-elect and repoint the sheriff term to it. The
--    existing row keeps council D1. Which of the two keeps the old id is arbitrary; nothing else references it (0 rows
--    in the tables listed above, measured 2026-11-29).
--
-- CAUSE (fixed in data/in-county-deep-dive/gen-migration.mjs in this change): person matching was one-way (a new
-- name was not compared with its own alternates), and any two matching names in a county became one person even when
-- both were 2026 winners. Controls: the fixed generator now stops on Delaware's two winners, and St. Joseph yields one
-- Redman row.
-- 🔴 OVERWRITTEN VALUES: office_terms ${SHERIFF_TERM}.politician_id was ${DW}; office_terms row for
--    St. Joseph commissioner D1 had politician_id ${DUP}. Nothing else is updated; one row is deleted (the duplicate).
BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${KEEP}' AND full_name = 'William Redman' AND is_active AND 'Bill Redman' = ANY (alternate_names);
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: canonical row is not the active William Redman (alt Bill Redman)'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${DUP}' AND full_name = 'Bill Redman' AND source LIKE '%CC_0540%';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: duplicate is not the CC_0540 Bill Redman (already merged?)'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
   WHERE t.politician_id = '${DUP}' AND o.title = 'Commission - District 1' AND g.geo_id = '18141' AND g.state = 'IN' AND t.term_start = DATE '2027-01-01';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: the duplicate does not hold exactly the St. Joseph commissioner D1 term from 2027'; END IF;
  SELECT (SELECT count(*) FROM essentials.office_terms WHERE politician_id = '${DUP}')
       + (SELECT count(*) FROM essentials.race_candidates WHERE politician_id = '${DUP}')
       + (SELECT count(*) FROM essentials.politician_images WHERE politician_id = '${DUP}')
       + (SELECT count(*) FROM essentials.politician_contacts WHERE politician_id = '${DUP}')
       + (SELECT count(*) FROM essentials.politician_name_aliases WHERE politician_id = '${DUP}')
       + (SELECT count(*) FROM transparent_motivations.politician_sources WHERE essentials_politician_id = '${DUP}')
       + (SELECT count(*) FROM inform.politician_answers WHERE politician_id = '${DUP}')
       + (SELECT count(*) FROM inform.evidence_items WHERE politician_id = '${DUP}')
       + (SELECT count(*) FROM inform.politician_context WHERE politician_id = '${DUP}')
    INTO n;
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: the Redman duplicate holds % rows across the checked tables, expected its 1 term', n; END IF;

  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${DW}' AND full_name = 'David Williams' AND source LIKE '%CC_0542%';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 pre: ${DW} is not the CC_0542 David Williams'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
   WHERE t.politician_id = '${DW}' AND g.geo_id = '18035' AND g.state = 'IN' AND t.term_start = DATE '2027-01-01'
     AND ((t.id = '${SHERIFF_TERM}' AND o.title = 'Sheriff') OR (t.id = '${COUNCIL_TERM}' AND o.title = 'Council - District 1'));
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0549 pre: David Williams does not hold exactly the Delaware sheriff and council D1 terms (% found)', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '${DW}';
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0549 pre: David Williams holds % terms, expected 2', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${DW2}';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0549 pre: the new David Williams row already exists'; END IF;
END $$;

CREATE TEMP TABLE cc0549_plan ON COMMIT DROP AS
SELECT unnest(ARRAY['${KEEP}', '${DUP}', '${DW}']::uuid[]) AS politician_id;

-- A DIFFERENT person who shares the name: the Democrat elected Delaware County sheriff, not the Republican elected to its
-- council D1 (2a7dc23a), the Escambia County FL school board member (02ff3b3f) or the 2026 Virginia U.S. Senate candidate (7c6be1d8).
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, alternate_names, is_active, source)
VALUES ('${DW2}', 'David Williams', 'David', 'Williams', ARRAY[]::text[], true,
        'Indiana Election Division, 2026 general: Delaware County Sheriff, David Williams (D) 16,754 — a different person from the Republican David Williams elected to Delaware County Council District 1 (CC_0549, Delaware County IN)');

${A2}

UPDATE essentials.office_terms SET politician_id = '${KEEP}' WHERE politician_id = '${DUP}';
UPDATE essentials.office_terms SET politician_id = '${DW2}' WHERE id = '${SHERIFF_TERM}' AND politician_id = '${DW}';

${B}

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, merged_at, evidence, moved)
VALUES ('${DUP}', '${KEEP}', 'Bill Redman', 'CC_0549', now(),
        'WVPE 2026-01-29: "Democratic St. Joseph County Sheriff Bill Redman ... filed his candidacy for the county commissioner 1st District seat held by ... Carl Baxmeyer"; the 2026 D1 result is Bill Redman over Carl H. Baxmeyer',
        jsonb_build_object('office_terms', 1));

DELETE FROM essentials.politicians WHERE id = '${DUP}';

DO $$
DECLARE who text; n int;
BEGIN
  SELECT p.id::text INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18141' AND g.state = 'IN'
    JOIN essentials.office_next_term ont ON ont.office_id = o.id JOIN essentials.politicians p ON p.id = ont.politician_id
   WHERE o.title = 'Commission - District 1';
  IF who IS DISTINCT FROM '${KEEP}' THEN RAISE EXCEPTION 'CC_0549 post: St. Joseph commissioner D1 from 2027 is %, expected the William Redman row', who; END IF;
  SELECT p.id::text INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18141' AND g.state = 'IN'
    JOIN essentials.office_current_holder och ON och.office_id = o.id JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE o.title = 'Sheriff';
  IF who IS DISTINCT FROM '${KEEP}' THEN RAISE EXCEPTION 'CC_0549 post: St. Joseph sheriff today is %, expected the William Redman row', who; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${DUP}';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0549 post: Redman duplicate still present'; END IF;

  SELECT p.id::text INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18035' AND g.state = 'IN'
    JOIN essentials.office_next_term ont ON ont.office_id = o.id JOIN essentials.politicians p ON p.id = ont.politician_id
   WHERE o.title = 'Sheriff';
  IF who IS DISTINCT FROM '${DW2}' THEN RAISE EXCEPTION 'CC_0549 post: Delaware sheriff from 2027 is %, expected the new David Williams row', who; END IF;
  SELECT p.id::text INTO who FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id
    JOIN essentials.governments g ON g.id = ch.government_id AND g.geo_id = '18035' AND g.state = 'IN'
    JOIN essentials.office_next_term ont ON ont.office_id = o.id JOIN essentials.politicians p ON p.id = ont.politician_id
   WHERE o.title = 'Council - District 1';
  IF who IS DISTINCT FROM '${DW}' THEN RAISE EXCEPTION 'CC_0549 post: Delaware council D1 from 2027 is %, expected the original David Williams row', who; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id IN ('${DW}', '${DW2}');
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0549 post: the two David Williams rows hold % terms, expected 1 each', n; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '${DW2}';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0549 post: new David Williams row holds % terms, expected 1', n; END IF;
  RAISE NOTICE 'CC_0549 OK: Redman rows merged (sheriff to 2026, commissioner D1 from 2027 on one row); Delaware sheriff-elect David Williams split from the council D1 David Williams';
END $$;

COMMIT;
`;
writeFileSync('migrations/CC_0549_in_county_duplicate_people_fixes.sql', sql);
console.log('wrote migrations/CC_0549_in_county_duplicate_people_fixes.sql');
