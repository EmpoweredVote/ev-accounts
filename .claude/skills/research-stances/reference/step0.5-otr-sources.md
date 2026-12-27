# research-stances — STEP 0.5 detail: On the Record sources

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it when STEP 0.5 starts.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

## STEP 0.5 — On the Record Source Discovery (tier-1 sources)

**Do this BEFORE any web research.** On the Record (the sibling transcript platform) already holds
speaker-attributed transcripts for many races — debates, forums, and news interviews. These are the
**strongest** stance/quote source we have (verbatim, timestamped, attributed to the candidate) and
they are what the `audit-quotes` source check verifies against. Skipping them was a real failure: a
prior CA-Governor run used WebFetch/Ballotpedia only and missed **18 of 21** available OTR sources.

🔴 **Every person, every run — not only candidates on a race (2026-10-07).** The race lookup below
misses a seated officeholder who is not on the ballot, a council member speaking in council, and a primary
forum linked only to the primary race (Matt Pierce's LWV forum was all three). So first, for each person:

```bash
node .claude/skills/research-stances/scripts/extract-otr.mjs --politician <uuid>[,<uuid>…] \
  --city <City> --names "<Full Name>[,…]"   # name fallback: also finds UNLINKED speakers by name
#   one file per meeting: backend/data/stance-research/otr-transcripts/politician/<slug>/<date>-<id8>.md
#   (only that person's turns; the header gives the OTR page, the linked races, and the real date when the
#   source's file name disagrees with the date On the Record lists)
cd backend && npx tsx scripts/list-discovered-sources.ts --politician <uuid> [--race <race_id> …]
#   discovery rows for the person, approved/ingested first — check these before any web search
```

A file marked "Found by name, NOT linked" is a speaker On the Record never linked (Mayor Kerry Thomson,
2026-05-06): confirm it is the person, ask the operator to relink (`run_local.py --relink-person "<name>"
--to-id <uuid> --dry-run` in on-the-record), and use the turns meanwhile.

Each meeting file is one batch source: `source_kind: "transcript"`, `url` = its OTR page,
`human_saved_path` = the file copied into `<batch>/human-saved/`. An `approved` discovery row that is not
yet ingested is a lead: cite the original (the outlet's page or video), never the discovery row itself.

If the politicians belong to a race, also resolve the `race_id` and pull the race's transcripts:

```bash
# Resolve the race_id from the candidate names (skip if the user already gave you a --race id)
cd backend && set -a && source .env && set +a && node --import tsx -e "
import { pool } from './src/lib/db.js';
const { rows } = await pool.query(\`
  SELECT rc.race_id::text, r.position_name, count(*)::int AS n_candidates
  FROM essentials.race_candidates rc
  JOIN essentials.races r ON r.id = rc.race_id
  JOIN essentials.politicians p ON p.id = rc.politician_id
  WHERE lower(p.full_name) = ANY(SELECT lower(n) FROM unnest(\$1::text[]) AS n)
  GROUP BY rc.race_id, r.position_name ORDER BY n_candidates DESC
\`, [process.argv.slice(2)]);
console.log(JSON.stringify(rows, null, 2));
await pool.end();
" -- "Name1" "Name2"
```

Then extract every candidate's speaker-attributed turns across the race's OTR sources:

```bash
node .claude/skills/research-stances/scripts/extract-otr.mjs \
  --race <race_id> --names "Full Name 1,Full Name 2"
# writes one markdown file per candidate to
#   backend/data/stance-research/otr-transcripts/<race_id>/<candidate>.md
# each source section is headed with its YouTube URL + OTR page URL (use these as source_url_1)
```

**Always pass `--names` with the candidates' DB `full_name`s.** Debate transcripts tag turns with a
`politicianSlug`, but news-interview transcripts attribute by `speakerName` only (slug is null) — and
those are often the majority of a race's sources. `--names` matches on speaker name (token-subset, so
"Karen Bass" matches the transcript's "Karen Ruth Bass"), which covers both. Without it the tool only
finds debate turns and silently misses every interview.

`extract-otr.mjs` uses the OTR public API only (no DB): `/api/people` (candidate names),
`/api/meetings` (the race's sources via `raceIds`), and paginated
`/api/meetings/{id}/transcript?page=N` (segments carry `speakerName` + `politicianSlug`). It prints
`OTR_SOURCES=<n> OTR_CANDIDATES=<n>` at the end.

- If `OTR_SOURCES=0`, the race isn't on the platform yet — go to STEP 1: the pages already saved, then its web tiers.
- Put each candidate's transcript file path into that candidate's research contract (STEP 1) as the
  **tier-1 source**. Draw verbatim quotes from it first, and use WebFetch only for topics the
  transcripts don't cover.
- Not a race (e.g. a single official)? Skip this step. Look in the pages already saved (`npm run page --prefix backend -- find --words "<regex>" --person <id>`), then research on the web.
