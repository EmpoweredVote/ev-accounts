# Nebraska county banners — pick up here

**One job: re-sweep Commons for Nebraska, then diff the operator's 73 saved picks against the
fresh shortlists and report how many still point at a photograph that exists.**

Nothing downstream is worth starting until that number is known. This step writes nothing to
production and needs no decisions from the operator.

---

## Why this file exists

The operator decided 73 of Nebraska's 93 counties on **2026-11-19**, in a published review
artifact, on a laptop. Those decisions reached **no** place production could see:

- not `essentials.county_banner_review` (92 IN + 3 DE only)
- not `essentials.county_banner_candidates` (IN 435, DE 15)
- not the `county_banner_frames` bucket — 465 objects in two bursts, 30 DE on 2026-11-20 and
  435 IN on 2026-12-02; frame keys are prefixed with the county geoid and **none begins `31`**
- not any branch of ev-accounts or essentials

On 2026-12-05 a session reported Nebraska county banners as zero. That was true of every place
it looked and false about the work. 🔴 **Nearly every rescued row carries
`"restoredBy": "rescue/all v2"` — the artifact had already lost and recovered this data once
before.** Do not let it live in one place again.

## The inputs

| What | Where |
| --- | --- |
| The 73 decisions | `review-decisions-2026-11-19.json`, beside this file, tracked in git |
| The authority | Artifact `Nebraska County Banners`, slug `d94d8570-3e4f-47e2-9c08-4646af6f0b74`, collection `review`. **Shared to the org on 2026-12-05**, so any account in the org can read it — read it with the artifact `db_list` / `db_query` tools, not by fetching the URL |
| Design doc | `docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md` — read it first |
| Programme notes | memory `project_county_banner_programme`, and `backend/data/in-headshots-2026/NOTES.md` for the Indiana precedent |

## Run it

```
npm run banners:candidates --prefix backend -- NE
```

Writes `data/county-banners/NE/<geoid>.json` (93 of them) plus `NE/img/`. Both are gitignored by
name; this file and the decisions file are not.

- ✅ **It will not clobber the decisions.** `buildStateCandidates` only `mkdir`s `img/` and writes
  `<geoid>.json` atomically via a temp file and rename. It never clears `outDir`. Verified
  2026-12-05 by reading it, before anyone ran it.
- It is **resumable** and skips a county already swept at the current `PIPELINE_VERSION`. There is
  no prior NE sweep on this machine, so expect a full 93-county run and real network time.
- 🔴 **Read the numbers it prints, not its exit code.** Its own comment says so: `counties`,
  `swept`, `with at least one candidate`, `rejected`, `unswept`. A green exit is not evidence it
  did anything.

## Then do the diff — this is the actual deliverable

For each of the 73 rows in `review-decisions-2026-11-19.json`, find its county's fresh
`<geoid>.json` and decide which bucket it falls in:

1. **Survives** — `optionTitle` is still in that county's candidate list.
2. **Moved** — still present, but at a different position. Fine, and expected.
3. 🔴 **Gone** — `optionTitle` is no longer a candidate. The saved crop was measured against a
   photograph that is no longer on offer, and it must not ship.

🔴🔴 **MATCH ON `optionTitle`, NEVER ON `optionIndex`.** Indiana paid for this: seven counties were
re-swept after review, which replaced their shortlists, and Allen County's saved keep still named
a file the re-sweep had removed — with a crop measured against that image, and a **green tick on
the page**. A saved choice can outlive the photograph it named and still read as done.
`optionIndex` is a position in a list that moves; `optionTitle` is the only durable key.

Report the three counts, and name every county in bucket 3. That is the number this whole step
exists to produce.

## What this step is NOT

- **Do not import.** `npm run banners:import --prefix backend -- NE` writes
  `county_banner_review` rows and is the next step, not this one.
- **Do not write a migration**, crop, upload, or touch the essentials repo yet.
- **Do not re-decide anything on the operator's behalf.** Bucket 3 counties need the operator to
  choose again, in a review surface, looking at the rendered band.

## Scope, so nobody reports this as finished when it is not

- Nebraska has **93** counties. The operator decided **73**. The ceiling today is **68 keep**;
  5 are `round2` (Custer, Frontier, Greeley, Harlan, Saunders) and want another look.
- The **20 counties with no row at all** are the ones the geometry lane found no candidate for.
  They are the caption lane's and plan 4's map tier's case, and 🔴 **the caption lane's promotion
  path has never run live** — Nebraska is what would first exercise it. Nebraska also has **no
  `G4110` place polygons** (only 32 states do), so its rows carry `place_list_available = false`
  and the provenance is weaker than Indiana's. Expect that; do not treat it as a defect.

## After the diff, the rest of the path

Import → operator re-decides bucket 3 → crop to **1700x540** → upload → migration into
`essentials.county_banner_review` (`CC_0572` is the pattern; ask the allocator for the slot, author
first) → essentials PR adding `CURATED_COUNTY` entries → regenerate the Civic Spaces table → deploy
→ verify a live render.

Two things already verified on 2026-12-05, so they need not be re-derived:

- **Civic Spaces needs no coverage row for a county.** `scripts/generate-banners.mjs:159` adds every
  `CURATED_COUNTY` geoid not already claimed by a place: `if (!places.has(geoid)) add(...)`. That
  matters because Nebraska has no seated county governments and will never get coverage rows.
  Essentials' own county tier is likewise keyed on `countyGeoId` alone. No `31xxx` geoid appears
  anywhere in essentials `coverage.js`, so the Marion-County collision hazard does not apply.
- 🔴 **The credit line IS load-bearing.** `add()` drops any asset whose path is in `uncredited`,
  and three banners are being skipped for exactly that reason right now (Portland ME,
  Springfield MO, West Valley City UT). Every Nebraska entry needs a credit line that parses to
  `title | author | licence`, or it reaches storage and never reaches Civic Spaces.

🔴 **The database is the destination, not this folder.** The decisions file is the bridge between
"the operator decided" and "the migration ran". For Nebraska that bridge was sixteen days long and
had nothing standing on it.
