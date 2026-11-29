/**
 * gen-migration.mjs — writes migrations/CC_0554 from plan.json. Run from backend/.
 *   node data/seed-in-legislature-2026/dedupe/gen-migration.mjs
 */
import 'dotenv/config';
import pg from 'pg';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { plan } = JSON.parse(readFileSync(join(HERE, 'plan.json'), 'utf8'));
const N = plan.length;
const MOVE = plan.filter((r) => r.basis === 'COMMITTEE');

// Two surname-only committee names get the identity spelled out (the committee alone names only a surname).
const EXTRA = {
  'Blake Johnson': ' The committee names only the surname; the identity rests on the duplicate\'s own name: the General Assembly\'s roster calls the District 100 member "Blake Johnson", and IN-2 (data/seed-in-legislature-2026/ROSTERS.md, R5) confirmed "Robert B Johnson" and "Blake Johnson" are one man, Robert Blake Johnson.',
  'Michael Crider`': ' The committee names only the surname; the duplicate\'s name is "Michael Crider" with a stray backtick, the seated member\'s exactly, and no other Crider sits in the General Assembly.',
};

const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const alt = (await c.query(`SELECT count(*) FILTER (WHERE alternate_names IS NULL)::int nul, count(*) FILTER (WHERE alternate_names = '{}')::int empty, count(*)::int n
                              FROM essentials.politicians WHERE id = ANY($1)`, [plan.map((r) => r.canonical_id)])).rows[0];
await c.end();
if (alt.n !== N || alt.nul + alt.empty !== N) throw new Error(`alternate_names not all empty: ${JSON.stringify(alt)}`);

const esc = (s) => String(s).replace(/'/g, "''");
const values = plan.map((r) => `  ('${r.retired_id}'::uuid, '${r.canonical_id}'::uuid, '${esc(r.retired_name)}', '${esc(r.canonical_name)}', '${r.seat}', '${r.basis}',\n   '${esc(r.evidence + (EXTRA[r.retired_name] ?? ''))}')`).join(',\n');
const roster = plan.map((r) => `--   ${r.seat.padEnd(6)} ${r.canonical_name.padEnd(24)} <- ${r.retired_name.padEnd(22)} ${r.basis}`).join('\n');

const sql = `-- CC_0554 — merge 40 duplicate person rows into the sitting Indiana legislators they duplicate. Indiana legislature deep seed.
--
-- WHY. The September Indiana repair (IN-2, CC_0101–CC_0104) left one debt unpaid. The discovery sweep of
-- 2026-05-22 (scripts/discover-indiana-candidates.ts, source 'indiana_discovery') created a person row for
-- every Indiana campaign committee it found, and for many sitting legislators that made a SECOND row beside
-- the one that holds the seat. CC_0101 deactivated those rows, CC_0102 moved their committee links to the
-- seated row, CC_0103/CC_0104 deleted their placeholder offices — and the empty person rows stayed. A name
-- search can still find them, and every future matcher has to step around them. This file merges them.
--
-- WHO. ${N} pairs, each a sitting member of the Indiana General Assembly (the current holder of a
-- STATE_LOWER or STATE_UPPER seat in Indiana) and an INACTIVE 'indiana_discovery' row for the same person.
-- Candidates were proposed by three readers — scripts/lib/person-key.mjs name keys; a 3-letter first-name
-- prefix + surname (Randy/Randall, Zach/Zachary, Doug/Douglas, Robb/Robert); and CC_0102's reviewed list
-- itself (J.D./John Prescott, Jake/Jacob Teshka, Mike/Miguel Andrade, the double surnames) — and NO PAIR IS
-- DECIDED BY A READER. Each enters only with evidence of identity:
--   REVIEWED (${N - MOVE.length})  in CC_0102's hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12:
--                 55 same, 13 different, 1 unsure), which already moved each one's committee link to the
--                 seated row. That review is the identity ruling; this file only finishes it.
--   COMMITTEE (${MOVE.length})  the duplicate still holds one candidate-committee link whose committee name names the
--                 seated member (Bob Heaton, Tony Isa, Blake Johnson, Michael Crider). The matcher behind
--                 CC_0102 never proposed these four, so they were never reviewed and their links never moved.
--                 The link moves here, with a provenance line appended to its notes.
-- Each pair's evidence is written into essentials.politician_merges.evidence below, per row.
-- Plan and the script that built it: data/seed-in-legislature-2026/dedupe/ (build-plan.mjs, plan.json).
--
-- WHAT EACH RETIRED ROW HOLDS, measured 2026-11-28: 0 rows in office_terms, race_candidates,
-- politician_images, politician_contacts, politician_name_aliases, politician_answers, evidence_items and
-- politician_context; 0 politician_sources rows except the 4 committee links above. The preconditions
-- re-assert all of it. politician_id_bridge is not readable by ev_api; its FK would stop the delete, so a
-- row there aborts the file rather than passing silently.
--
-- WHAT IT WRITES. Per pair: append the retired name to the seated row's alternate_names (so a search for
-- "Matthew Lehman" still finds Matt Lehman), record the merge in essentials.politician_merges, delete the
-- retired row. Moves the 4 committee links. Touches no seat, term, race, photo or stance.
-- 🔴 PRIOR VALUES. alternate_names on all ${N} seated rows: ${alt.nul} NULL, ${alt.empty} '{}' (empty) — measured
-- 2026-11-28. The 4 moved links pointed at the retired rows named in politician_merges.retired_id; their notes
-- are appended to, never replaced. The deleted rows are recorded by id and name in politician_merges.
--
-- NOT DONE. The other reviewed pairs whose seated member no longer sits (e.g. Shane Lindauer, Brad Barrett) and
-- the non-legislators in CC_0102's list (Braun, Rokita, Spartz, Rush, Massa…) are outside this file's scope.
--
-- PAIRS (seat, seated member <- retired duplicate, basis):
${roster}
--
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0554_in_legislature_merge_discovery_duplicates.sql

BEGIN;

CREATE TEMP TABLE cc_0554_plan (retired_id uuid PRIMARY KEY, canonical_id uuid NOT NULL, retired_name text NOT NULL,
  canonical_name text NOT NULL, seat text NOT NULL, basis text NOT NULL, evidence text NOT NULL) ON COMMIT DROP;
INSERT INTO cc_0554_plan VALUES
${values};

CREATE TEMP TABLE cc_0554_src_before ON COMMIT DROP AS
SELECT count(*)::int AS on_retired,
       (SELECT count(*)::int FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.canonical_id = s.essentials_politician_id) AS on_canonical
  FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.retired_id = s.essentials_politician_id;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0554_plan;
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0554 pre: plan holds % rows, expected ${N}', n; END IF;
  SELECT count(*) INTO n FROM (SELECT canonical_id FROM cc_0554_plan GROUP BY 1 HAVING count(*) > 1) x;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554 pre: % seated rows are the target of two merges', n; END IF;

  -- every retired row is still the inactive discovery row this file names (0 = already merged: stop)
  SELECT count(*) INTO n FROM cc_0554_plan p JOIN essentials.politicians r ON r.id = p.retired_id
   WHERE r.full_name = p.retired_name AND r.source = 'indiana_discovery' AND NOT r.is_active;
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0554 pre: % of ${N} retired rows are the inactive indiana_discovery rows named (already merged?)', n; END IF;

  -- every canonical row is the named, current holder of an Indiana legislative seat
  SELECT count(*) INTO n FROM cc_0554_plan p JOIN essentials.politicians c ON c.id = p.canonical_id
   WHERE c.full_name = p.canonical_name
     AND EXISTS (SELECT 1 FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
                   JOIN essentials.districts d ON d.id = o.district_id
                  WHERE och.politician_id = c.id AND lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER'));
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0554 pre: % of ${N} canonical rows are the named sitting Indiana legislators', n; END IF;

  -- the retired rows hold nothing but the committee links of the COMMITTEE pairs
  SELECT (SELECT count(*) FROM essentials.office_terms t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM essentials.race_candidates t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM essentials.politician_images t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM essentials.politician_contacts t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM essentials.politician_name_aliases t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM inform.politician_answers t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM inform.evidence_items t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
       + (SELECT count(*) FROM inform.politician_context t JOIN cc_0554_plan p ON p.retired_id = t.politician_id)
    INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554 pre: the retired rows hold % rows in the checked tables, expected 0', n; END IF;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.retired_id = s.essentials_politician_id
   WHERE p.basis = 'COMMITTEE' AND s.source_system = 'indiana';
  IF n <> ${MOVE.length} THEN RAISE EXCEPTION 'CC_0554 pre: % committee links on the COMMITTEE rows, expected ${MOVE.length}', n; END IF;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.retired_id = s.essentials_politician_id
   WHERE NOT (p.basis = 'COMMITTEE' AND s.source_system = 'indiana');
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554 pre: % other source links on the retired rows, expected 0', n; END IF;
  -- UNIQUE (essentials_politician_id, source_system, external_id): a collision would abort the move
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.retired_id = s.essentials_politician_id
    JOIN transparent_motivations.politician_sources s2 ON s2.essentials_politician_id = p.canonical_id
     AND s2.source_system = s.source_system AND s2.external_id = s.external_id;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554 pre: % links would collide with one already on the seated row', n; END IF;
END $$;

UPDATE transparent_motivations.politician_sources s
   SET essentials_politician_id = p.canonical_id,
       notes = btrim(coalesce(s.notes, '')) || E'\\n'
               || 'CC_0554 (2026-11-28): repointed from the duplicate indiana_discovery row "' || p.retired_name
               || '" to the sitting legislator "' || p.canonical_name || '" (' || p.seat || '), which the committee name identifies.',
       updated_at = now()
  FROM cc_0554_plan p
 WHERE s.essentials_politician_id = p.retired_id AND p.basis = 'COMMITTEE';

UPDATE essentials.politicians c
   SET alternate_names = array_append(coalesce(c.alternate_names, '{}'), p.retired_name)
  FROM cc_0554_plan p
 WHERE c.id = p.canonical_id
   AND NOT (p.retired_name = ANY (coalesce(c.alternate_names, '{}')));

INSERT INTO essentials.politician_merges (retired_id, canonical_id, retired_name, migration, evidence, moved)
SELECT p.retired_id, p.canonical_id, p.retired_name, 'CC_0554', p.evidence,
       jsonb_build_object('transparent_motivations.politician_sources', CASE WHEN p.basis = 'COMMITTEE' THEN 1 ELSE 0 END,
                          'essentials.office_terms', 0, 'essentials.politician_images_deleted', 0)
  FROM cc_0554_plan p
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_merges m WHERE m.retired_id = p.retired_id);

DELETE FROM essentials.politicians r USING cc_0554_plan p WHERE r.id = p.retired_id;

DO $$
DECLARE n int; b_ret int; b_can int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politicians r JOIN cc_0554_plan p ON p.retired_id = r.id;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0554: % retired rows still exist', n; END IF;

  SELECT count(*) INTO n FROM essentials.politician_merges m JOIN cc_0554_plan p
      ON p.retired_id = m.retired_id AND p.canonical_id = m.canonical_id AND m.migration = 'CC_0554' AND m.evidence = p.evidence;
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0554: % of ${N} merges recorded with their evidence', n; END IF;

  -- each seated row carries its retired name exactly once, and is still seated
  SELECT count(*) INTO n FROM cc_0554_plan p JOIN essentials.politicians c ON c.id = p.canonical_id
   WHERE array_position(c.alternate_names, p.retired_name) IS NOT NULL
     AND array_length(array_positions(c.alternate_names, p.retired_name), 1) = 1;
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0554: % of ${N} seated rows carry the retired name once in alternate_names', n; END IF;

  -- the links moved, none created or lost: before (retired + canonical) = after (canonical)
  SELECT on_retired, on_canonical INTO b_ret, b_can FROM cc_0554_src_before;
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.canonical_id = s.essentials_politician_id;
  IF b_ret <> ${MOVE.length} OR n <> b_ret + b_can THEN
    RAISE EXCEPTION 'CC_0554: source links before % on retired + % on seated, after % on seated (expected ${MOVE.length} to move)', b_ret, b_can, n;
  END IF;

  -- the four moved links sit on the right people
  SELECT count(*) INTO n FROM transparent_motivations.politician_sources s JOIN cc_0554_plan p ON p.canonical_id = s.essentials_politician_id
   WHERE p.basis = 'COMMITTEE' AND s.source_system = 'indiana' AND s.notes LIKE '%CC_0554 (2026-11-28): repointed from the duplicate indiana_discovery row "' || p.retired_name || '"%';
  IF n <> ${MOVE.length} THEN RAISE EXCEPTION 'CC_0554: % of ${MOVE.length} moved committee links sit on their seated member', n; END IF;

  RAISE NOTICE 'CC_0554 ok: % duplicate rows merged into sitting Indiana legislators, % committee links moved, alternate names recorded', ${N}, b_ret;
END
$$;

COMMIT;
`;
const dest = join(HERE, '../../../migrations/CC_0554_in_legislature_merge_discovery_duplicates.sql');
writeFileSync(dest, sql);
console.log(dest, N, 'pairs', MOVE.length, 'moves');
