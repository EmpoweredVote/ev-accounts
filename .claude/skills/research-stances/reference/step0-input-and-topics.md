# research-stances — STEP 0 detail: input, jurisdiction, topics

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it when STEP 0 starts.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

## STEP 0 — Parse Input

Parse `$ARGUMENTS` for:
- **Politician names**: comma-separated list (e.g., `"Brad Sherman, Maxine Waters"`)

There is **no topic filter.** Research every topic in the `TOPIC SCALE REFERENCE` block for the
politician's level (ruling 2026-09-24, Chris Andrews: the local reference keeps all 35 topics).
`build-stance-topic-bundle.ts` has no `--topics` flag. A topic in the block that this office holds no
lever on is a scope blank (spec §4.9) — record it as a blank row with the reason; do not drop it.

If `$ARGUMENTS` is empty, ask the user:
> "Which politician(s) would you like me to research? You can provide names (e.g., 'Brad Sherman, Maxine Waters') or a body (e.g., 'Bloomington City Council')."

### Jurisdiction Resolution

If the input looks like a legislative body (e.g., "Bloomington City Council", "California State Senate"), resolve it to individual politicians by querying the database:

```bash
cd backend && set -a && source .env && set +a && node --import tsx -e "
import { pool } from './src/lib/db.js';
const { rows } = await pool.query(\`
  SELECT DISTINCT ON (p.id) p.id, p.full_name, o.title, c.name AS chamber_name
    FROM essentials.office_current_holder och
    JOIN essentials.offices o ON o.id = och.office_id
    JOIN essentials.chambers c ON c.id = o.chamber_id
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE c.name ILIKE '%' || \$1 || '%'
   ORDER BY p.id, o.title
\`, [process.argv[2]]);
console.log(JSON.stringify(rows, null, 2));
await pool.end();
" -- "SEARCH_TERM"
```

Replace `SEARCH_TERM` with the relevant part of the user's input (e.g., "City Council" for "Bloomington City Council").

DISTINCT ON (p.id) is required — a politician-rooted join fans out for anyone holding two offices (CLAUDE.md).

If no results, tell the user and ask them to provide specific names instead.

### Topic Resolution — the open season's questions, per office level

**ALWAYS resolve the topic set and its rung texts fresh from the DB before every research run,
through the open season's pin. Never use a hardcoded list, never read `inform.compass_stances`, and
never filter on `is_live`.** The bundle builder below does this, and it is the only topic source for a
batch.

🔴 **`inform.compass_stances` is FROZEN at v1 and `is_live` does not gate the season read
path.** Both fail silently: the frozen table returns a complete, plausible ladder on the right
subject with the wrong rungs, and an `is_live = true` filter drops pinned topics (measured
2026-09-23: 17 of 60 dropped, and 29 of 60 with rungs that differ from the frozen table).

Build the batch bundle:

```bash
cd backend && set -a && source .env && set +a
npx tsx scripts/build-stance-topic-bundle.ts --dir data/stance-research/<YYYY-MM-DD-batch> \
  --race <race_id> [--race <race_id> ...]          # candidates on these races
  # or, for officeholders not on a race:  --politician <uuid>:<federal|state|local|judicial|school>
```

It reads the open season's pins (`season_questions`) and prints the **served** text of each: the latest
published/superseded revision of the pin's version (ADR 0006; `seasonService.servedRevisionLateral`, the
same resolver the voter compass uses), then its `compass_stance_revisions`.

🔴 **The served text, not the pin's own rungs.** Every open-season pin is a superseded revision, and on
13 of the 60 topics its rung text differs from what voters read (measured 2026-09-24 — abortion on all
five rungs). Evidence must match the text voters read. The bundle does this for you; never read rungs
off `season_questions.topic_revision_id` directly.

The bundle
writes `topics.json` + `politicians.json` into the batch dir, and prints one
`TOPIC SCALE REFERENCE (<level>)` block per office level — already filtered to the topics that
apply at that level (`compass_topic_roles`). Paste the block matching each politician's level
into that politician's research contract (STEP 1). A politician printed under `level unknown` needs a
person to set the level (`--politician <uuid>:<level>`, added alongside the same `--race`) before
research. The bundle keeps one entry per person, so giving someone by both `--race` and `--politician`
is fine. Each person's `full_name` in `politicians.json` is the spelling every batch file must use.

Notes on reading the result:

- **`school` is a K-12 school board** (CA_0256; rulings 2026-09-23 / 2026-09-24, Chris Andrews). Its
  reference lists only the eight Education Lens topics (`education-*`). `school-vouchers` is not asked of
  a school board. A **community-college** trustee board (district label says "Community College";
  `COMMUNITY_COLLEGE_LABEL_RE` in `backend/src/lib/topicApplicability.ts`) prints under `level unknown`.
  It is outside every level: leave it out of the batch, and do not force it to `school` or `local`.
  A state board of education stays `state`. A school board filed on a city district (district_type
  LOCAL, e.g. Portland, Augusta, Lewiston and Westbrook ME; `SCHOOL_BOARD_OFFICE_RE`) also prints under
  `level unknown`: its district must be re-typed to SCHOOL before research. Do not research it as `local`.
- **It resolves whichever season is open, by status — do not hard-code a season number.** A run
  writes into the open season, so the open season's rung text is the text your evidence must match,
  even while a draft season with a different pin exists.
- **If no season is open, the bundle exits 1 and writes nothing. STOP.** (It also exits 1 when a
  pinned ladder does not have exactly five rungs.) Do not fall back to the frozen table. The write path
  sources its insert from a join on the open season, so with none open nothing is written and nothing
  raises.
- Each topic prints `pin: …` and `served: …`, and `topics.json` keeps both (`topic_revision_id` = the
  pin, which an answer write records; `served_revision_id` = the revision whose text you are shown).
  `verify-stance-research` refuses the batch if either one has moved since the bundle was built — a
  clarifying publish changes the served text without moving the pin. Carry them through.
- Scope is already applied: each level's block lists only the topics `compass_topic_roles` offers at
  that level, and `stance-gate` refuses a row outside it (`topic-out-of-scope`). A topic offered at a
  level can still have rungs this officeholder may not lawfully do — read §4.9 of the program design
  (`docs/superpowers/specs/2026-09-23-stance-program-design.md`) before starting the topic. A scope
  blank recorded there is closed research, not a gap to re-queue.

Work from the **full bundle output** — including the rung texts for every value. Never hardcode, and
never restate a ladder from memory: given only a `topic_key`, a model defaults to 1 = oppose /
5 = support and systematically inverts topics like `ai-regulation` and `tariffs`, which run the other
way.

**Confirm before proceeding.** Show the user:
- List of politicians to research
- The open season's number, and the topic count it pinned
- Topics in scope (every topic in each level's block — there is no filter)
- Estimated scope from the bundle (politicians × in-scope topics for each one's level)
