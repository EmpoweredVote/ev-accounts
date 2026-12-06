---
status: accepted
---

> **Decided 2026-12-03 (Chris Andrews).** Written as Task ID-1 of the bill-history build-out
> (`.planning/todos/2026-12-03-bill-history-00-INDEX.md`, local planning folder). Tasks ID-2 to ID-7
> and the Open States importer (Task 3.1) carry this decision out; none of them is built yet.
> Counts below were measured on production on 2026-11-19 to 2026-12-03. Re-measure before relying on one.

# One standard for outside person ids

Every outside system names a legislator with its own number. Congress uses bioguide ids. Open States
uses `ocd-person/…`. LegiScan uses its own `people_id`. Some states issue member ids of their own,
and cities using Legistar or OnBoard issue theirs. We attach votes, bills and research findings to
people through these numbers, so a wrong link puts one person's record on another.

We decided: **our politician UUID is the anchor, every outside id lives in one table, each level of
government has one primary id, and only links made by seat or by a trusted id may carry a record.**

## Why now

1. **Name matches put votes on the wrong people.** The LegiScan importer (`src/lib/legiscan/importer.ts`)
   links people by name. In California that put five senators' LegiScan ids on Assembly members with
   similar names (Rubio → Stefani, Stern → Hart, Smallwood-Cuevas → J. Gonzalez, Richardson → Ortega,
   Archuleta → Chen). The repair of 2026-11-20 moved 58,606 votes to the right senators
   (`scripts/member-ids/repair-legiscan-person.ts`). `CA_0402` deleted 8 more wrong Open States ids that
   had been written by name. Re-importing does not undo a wrong link.
2. **State member ids are not stable in the same way.** GA, ID, PA, SC and MN keep one id per person.
   VA, KS, MA and MD issue a new id when a member changes chamber. AZ, SD and WI issue a new id every
   session. A state member id cannot be the common key.
3. **The bill-history backfill needs a key for every member back to 2009 or earlier**, including people
   who have left office. Open States covers every state, keeps one id per person across sessions and
   chambers, and is the source the backfill reads.
4. **Stage 5 research builds its own id files** (`idmap.tsv`), and `convert.py` gives Open States data
   made-up LegiScan-shaped numbers. Without a rule, those numbers can leak into the database.

## Decision

### 1. The anchor and the one table

- The anchor is `essentials.politicians.id` (our UUID).
- Every outside person id lives in **`essentials.legislative_politician_id_map`**. Since `CA_0401` it has
  NOT NULL `id_type` and `id_value`, a foreign key to `politicians`, `UNIQUE (politician_id, id_type, id_value)`, and a
  `match_method` of `seat`, `id_crosswalk`, `name` or `manual`. `CA_0402` allows any state's own id as
  `<two-letter state>-<name>` (`mn-lrl`, `ga-member` …).
- **A copy of an id anywhere else is derived from the map and never edited by hand.** Today that means
  `politicians.bioguide_id` and the Stage 5 `idmap.tsv` files. Where the copy and the map disagree, the
  map is right and the copy is rebuilt. Task ID-5 builds `idmap.tsv` from the map only.
  - ✅ Done 2026-12-05 (ID-5): `link_check.py --from-db --write` writes it from trusted rows and fails a line the map
    does not hold. Name matches go to a leads file. A voter Open States could not name is recovered upstream, with a
    checked entry in `convert.py`'s `name_overrides.json`, so its votes come back under an Open States id the map
    already trusts. The map holds no name labels.
- **One id names one person.** `CA_0401` (2026-11-19) made this a rule: the unique index
  `uq_leg_id_map_type_value` on `(id_type, id_value)`. A person may still hold many ids (an Open States id,
  a bioguide id, a LegiScan id …); the rule is per id, not per person.
  - ⚠ An earlier correction here (2026-12-04, Task ID-2) said this rule did not exist. It read
    `pg_constraint` only, and the rule is an index, not a constraint. Task ID-4 found the index
    (2026-12-05) and `CA_0480`'s gate proves it refuses a shared id.

#### `politicians.bioguide_id` (decided 2026-12-04, Chris Andrews)

- **Done:** `CA_0467` put every bioguide id into the map. The column held 601 real ids (an earlier count of
  1,086 included 485 empty strings); 461 were missing from the map. Each id was checked against
  unitedstates/congress-legislators: **541 rows are `seat`** (one of our House or Senate terms for the person
  overlaps an official term of that id on the same seat) and **60 are `name`** (no seat in our data to confirm
  it: former members now in other offices, and people whose only federal term with us starts in 2027).
  After it ran, the map and the column agree for all 601 people.
- **The column's future: move the readers to the map, then retire the column.** It is not dropped yet.
  About 15 files read it: the federal vote and bill loaders (`src/lib/federal/`, `scripts/federal-bills/`),
  `scripts/stage5/federal-votes.ts`, `scripts/lib/federalTableRead.ts`, `src/lib/leadershipDrift/`,
  `src/lib/fecResearch.ts`, `src/lib/fecFinanceSummary.ts`, `scripts/congress-sponsorship-leads.mjs` and a few
  reports. No frontend reads it, and the API does not return it.
  - Readers that attach votes or findings read **trusted** rows only, so the 60 `name` ids stop reaching them.
    That is the intended effect; each of those people needs a seat or crosswalk check before their record links.
  - ✅ **Readers moved (2026-12-05, Task ID-2b).** Every reader now goes through `TRUSTED_BIOGUIDE_ROWS_SQL` or
    `trustedBioguideSql()` in `backend/src/lib/memberIds.ts`. The federal Python loaders and
    `congress-sponsorship-leads.mjs` carry a copy of the same text (they cannot import TypeScript);
    `memberIds.test.ts` fails if a copy differs. `federal_bills_apply.py` no longer copies the column into the map.
    Before the switch, `CA_0496` raised 48 of the 60 `name` rows: 36 because Wikidata lists, for the bioguide id,
    the office we hold for the person (`manual`); 7 by a confirmed FEC candidate id that congress-legislators lists
    for the bioguide id (`id_crosswalk`); 5 by the official page of the person's current office (`manual`). A
    control that paired each person with the wrong id confirmed 0 of 60. **12 stay `name`**, listed in
    `CA_0496`'s header; Bean and Peltola can be re-checked by seat once the 120th Congress roster is published.
  - **Until the column is dropped, a migration that sets a bioguide id writes the map row and the column in the
    same file.** The health check (§ 7, item 5) counts any difference.
  - The column is dropped in its own task, after the last reader has moved and one weekly health check shows
    no difference.

### 2. One primary id per level

| Level | Primary `id_type` | How it is matched |
|---|---|---|
| Congress | `bioguide` | the bioguide id itself (published by Congress) |
| State legislators | `openstates` (`ocd-person/…`) | by seat: state, chamber and district, against Open States' roster |
| Local councils | the city system's id: `legistar`, `onboard` | by seat or by the city's own roster |

- **FEC candidate ids are not person ids in this sense.** One person can run under several FEC ids (a
  House run, then a Senate run). They stay in `transparent_motivations.fec_candidate_ids` (`CA_0390`),
  which has its own review status (`needs_review` ids count for nothing). This decision does not move them.
- **`politicians.external_id` is a legacy row key, not a person id, and stays out of the map**
  (Task ID-7, measured 2026-12-05). The retired Go server's GORM model created it
  (`Politician.ExternalID int gorm:"uniqueIndex"`); no migration here adds it. Of 10,951 set values:
  - **10,457 negative** values are keys our seeding migrations mint by hand, one block per batch
    (`-(state FIPS ‖ seq)`, `-(place GEOID ‖ seq)` and similar), used as the `ON CONFLICT` key. § 5
    keeps made-up ids out of the map.
  - **493 positive** values are retired vendor keys for a person **in one office**: BallotReady's
    office-holder `databaseId` (`source = 'ballotready'`, 362) and Cicero's `OfficialID`
    (`source = 'cicero'`, 105), plus 26 rows in the same ranges whose `source` was relabelled. Neither
    vendor is a primary id at any level, and with both feeds retired no link can be re-checked by
    seat or crosswalk, so they are not copied into the map.
  - **One row held `0`**, which the Go server used for "none". `CA_0493` set it to NULL.

  The values are unique (one unique constraint since `CA_0494` dropped two identical copies). The public API still returns the column and
  the partner CSV export ships it flagged `external_id_is_synthetic`; no vote, bill or research reader
  joins on it. `chambers.external_id` and `districts.external_id` have the same history (positive =
  BallotReady position id or Cicero chamber/district key). `CA_0493` (applied 2026-12-05) writes this
  into a comment on each of the three columns.

### 3. Secondary ids are linked through the primary id

LegiScan `people_id` and the states' own member ids (`ga-member`, `mn-lrl`, `mn-senate-mem` …) are
secondary. A secondary id is linked to a politician in one of two ways:

- **by seat and session**: the id's chamber, district and session match a term we hold for the person
  who already holds the primary id; or
- **by an id crosswalk**: a source that prints both ids for one person (for example the Open States
  person file listing a LegiScan id, or a legislature page linking its member id to the seat).

**Never by name alone.** A name match is a lead to check, not a link.

### 4. Trust: which rows may carry a record

- Only rows with `match_method` in **`seat`, `id_crosswalk`, `manual`** may attach votes, sponsorships,
  cosponsorships or research findings to a politician. The code list is `TRUSTED_MATCH_METHODS` in
  `backend/src/lib/memberIds.ts`; readers go through `loadMemberIds()`, which skips `name` rows.
- `name` rows stay in the table as leads. About 4,100 LegiScan rows are `name` rows today. Task ID-3
  re-matches them by seat; a row that cannot be re-matched stays a lead.
- A `manual` row names the document it was checked against in `source` and the check date in
  `verified_at`.

### 5. No made-up ids

`backend/scripts/stage5/openstates/convert.py` writes Open States data in LegiScan's file shape and has
to invent LegiScan-shaped numbers to do it: people from **9000001**, sessions from **900001**, bills,
roll calls and documents from **90000001**. These numbers exist only inside those disk folders.

- They **never** enter `legislative_politician_id_map`, `legislative_bills`, `legislative_votes`,
  `legislative_bill_cosponsors` or `legislative_sessions`.
- The database importer for Open States (Task 3.1) reads Open States' own ids (`ocd-person/…`,
  `ocd-bill/…`, `ocd-vote/…`, session identifiers), not the `convert.py` output.
- ✅ The database refuses them (`CA_0480`, Task ID-4): CHECK constraints on a `legiscan` id in the map
  (below 9000001), on `legiscan_dataset_state` and `legiscan` sessions (below 900001), and on `legiscan-`
  bill and roll-call ids (below 90000001; added NOT VALID on `legislative_bills` and `legislative_votes`, so
  old rows are not re-read). The same CHECK requires an `openstates` session id to start `openstates:`.
- `convert.py` writes, per person, how each `people_id` was found (`people_id_found_by` in
  `.openstates.json` and in each person file): `photo` (a real LegiScan id matched by the legislature's
  member photo number), `name` (a real id matched by name and chamber), `unknown` (a real id an older run
  bridged without recording how), `made_up`. Only `photo` is a trusted link; a research tool refuses the rest.
- Keep `id_registry.json` (in the local LegiScan cache, `.planning/research/legiscan-cache/openstates/`):
  it is the only record of which made-up number stands for which Open States id inside the disk folders.

### 6. Former members

The bill-history backfill attaches votes and sponsors from years when today's legislators served beside
people who have since left. **A former member's key is also their Open States person id.**

- If we hold a politician row for them, their `openstates` id goes into the map like anyone else's,
  matched by seat in the session they served (`seat`), or from the Open States person file (`id_crosswalk`).
- If we hold no politician row, what the backfill stores (a row with no politician and the printed name,
  or nothing) is decided by the bill-history backfill ADR (Task 1.3). Whatever it decides, the Open
  States person id is stored with the row so the link can be made later without a name match.

### 7. The health check

Task ID-6 adds a weekly report to job health (`src/lib/jobHealth.ts`, `jobHealthRules.ts`), run after the
`member-ids` step of `ev-jobs-legiscan`. It counts:

1. **ids pointing at two people.** Should be 0. The unique index `uq_leg_id_map_type_value` (§ 1) refuses it,
   so this count is a control on the index.
2. **people with two ids of one type.** One today (a Kansas senator holding two LegiScan ids). Id types
   from states that issue a new id per session or chamber move (AZ, SD, WI; VA, KS, MA, MD) are exempt
   by rule.
3. **sitting state legislators with no trusted `openstates` id**, and **members of Congress with no
   `bioguide` id.** The view `essentials.legislator_member_id_gaps` (`CA_0402`) already lists the first.
4. **`name` rows, by id type.** Should fall after Task ID-3.
5. **`politicians.bioguide_id` values that differ from the map** (after Task ID-2).

It alerts on a rise from the week before, not on a standing count.

Built 2026-12-05 (`src/lib/memberIdHealth.ts`, job-health rule (j)): the `member-ids` job logs the counts to
`ops.job_run_log` (job `member-ids`) after each sync. `scripts/member-ids/id-health-control.ts` prints the report
and proves each count moves, on production data, in a transaction it always rolls back. The standing counts on
2026-12-05: 0 · 1 · 138 state legislators and 0 members of Congress · `name` rows legiscan 247, bioguide 60,
onboard 9, legistar 5 · 0.

## Consequences

- New loaders write to the map and say how each row was matched. A loader that can only match by name
  writes `name` rows, and nothing reads them as links.
- Code that attaches a record to a person reads trusted ids only. Code that writes a copy of an id
  (a column, a TSV) builds it from the map.
- The LegiScan importer's name matching stays until Task ID-3 replaces it with a seat match. Until then,
  LegiScan-sourced votes on a `name`-matched person are not trusted by readers that go through
  `loadMemberIds()`.
- Adding a state's own member id needs a loader and a link regex (`STATE_MEMBER_IDS` in
  `legislatorSeatMatch.ts`), not a migration.

## Rejected

- **LegiScan `people_id` as the state key.** It is our current source of state votes, but its links are
  name-made in our data, and LegiScan's API is capped (10,000 queries a month, shared with production).
- **Each state's own member id as the key.** Its stability differs by state (§ Why now, item 2), and
  several states publish none.
- **A new table per id type.** The map already holds every type with one uniqueness rule; a second table
  would need its own.
