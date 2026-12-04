---
status: accepted
---

> **Decided 2026-12-04.** Placement and the former-member rule were decided by Chris Andrews on
> 2026-12-04 (Task 1.2, `.planning/research/bill-history/backfill-size.md`, local planning folder).
> The rest was written as Task 1.3 of the bill-history build-out
> (`.planning/todos/2026-12-03-bill-history-00-INDEX.md`) and is accepted when this file merges.
> The Open States importer (Task 3.1), the WA overlap check (3.2), the loads (3.3, 4.x) and the
> legislature roll calls (5.x) carry it out; none of them is built yet. Schema facts below were read from
> the production catalog on 2026-12-04. Re-read before relying on one.

# Bill history from Open States: where it lives and how it meets LegiScan

Season 3 research needs each sitting state legislator's record for as long as they have served. The
database holds only the two LegiScan sessions per state that the weekly job loads (about 2023–2026, 32
states). The rest of the history comes from the free Open States bulk dump.

Two sources now describe the same bills. They name them differently, they number sessions differently,
and they sometimes disagree. This record says where the history goes, how a bill from one source is
recognised in the other, which source wins, and how votes reach the right person.

We decided: **the history goes into the existing tables with `source = 'openstates'`; a session belongs
to exactly one source; LegiScan rows are never touched; votes and sponsors attach only through a trusted
Open States person id; former members we do not hold are not stored; party is never read.**

## 1. Where history lives

- The same production tables: `essentials.legislative_sessions`, `legislative_bills`,
  `legislative_bill_cosponsors`, `legislative_votes`.
- Window: every Open States session from **2017** that starts before the first session LegiScan holds
  for that state. For the 14 annual-session states (AZ CO FL HI ID IN KY MD MS MO OR SD UT VA) that
  includes 2023–24. Going back further is a per-state decision for Task 2.8's target list, not a change
  to this record.
- Every bill in a loaded session is stored. Votes and cosponsorships are stored only for people we hold
  (§ 5).
- Expected size: about **4.4 GB** (464k bills, 669k cosponsor rows, 7.95M member votes). The database
  was 39.9 GB on 2026-12-04, against a 50 GB guide for Small compute.

Rejected: a separate history schema (same disk cost, and every reader must know two places), and files
only (the local disk is 98% full, one machine only, and the database never holds the record).

## 2. Ids and the cross-source key

### Ids each source writes

| Table | Column | LegiScan writes | Open States writes |
|---|---|---|---|
| `legislative_sessions` | `external_id` | the LegiScan session id, bare (`2037`) | **`openstates:<identifier>`** (`openstates:2017-2018`, `openstates:2019s1`) |
| `legislative_bills` | `external_id` | `legiscan-<bill_id>` | the Open States bill id, `ocd-bill/<uuid>` |
| `legislative_votes` | `external_vote_id` | `legiscan-<roll_call_id>` | the Open States vote id, `ocd-vote/<uuid>` |
| all three | `jurisdiction` | lowercase state name (`washington`) | the same |

The session prefix is required. Both unique keys are `(external_id, jurisdiction)`, and LegiScan session
ids are four-digit numbers that look like years (California 2023–24 is `2016`). A bare Open States
identifier `2016` would collide with it.

Never the made-up numbers from `convert.py` (ADR 0009 § 5).

### Recognising one bill in both sources

LegiScan and Open States give the same bill different ids, so the unique key cannot see a duplicate.
**The cross-source key is: state + matched session + normalised bill number.**

- **Normalised bill number:** upper case; remove spaces, dots and hyphens; split into the letter prefix
  and the number; drop leading zeros from the number. `HB 1234`, `HB1234` and `H.B. 1234` all become
  `HB|1234`. LegiScan writes some states with padded numbers (Florida `S0580`), which becomes `S|580`.
- **Prefix spellings differ between sources in some states** (for example `S` against `SB`). A
  per-state alias list lives in the importer's code. An alias enters it only when the overlap check
  for that state (§ 3) shows the pairs it creates are one-to-one. It is never guessed.
- The key is computed in code, after reading one session's bills by `session_id` (§ 7). No column or
  expression index holds it.

### Matching sessions

The two sources split sessions differently, and our LegiScan session rows hold no dates: only a name of
the form `2023-2024 Washington Regular Session` and the LegiScan id.

- **Sessions are matched in a reviewed file, not at run time.** `backend/data/bill-history/session-crosswalk.tsv`
  holds one row per Open States session the backfill touches: state, Open States identifier, its
  classification (primary or special), start and end year, and the LegiScan session id it matches, or
  `none`.
- A row is matched when the state, the start and end years, and the primary/special class agree. A
  special session also needs the same ordinal (first, second …) or the same dates. Anything else is
  `none` with a note.
- Each state's load PR adds its rows to the file. The importer refuses a session that has no row.
- Special sessions are sessions in their own right. They are never folded into the regular session of
  the same year.

## 3. Precedence

**A session belongs to exactly one source.**

- **LegiScan rows are never changed by the Open States importer.** Every upsert it runs conflicts only
  on its own ids, and every `DO UPDATE` carries `WHERE <table>.source = 'openstates'`.
- **A session the crosswalk matches to a LegiScan session is not loaded.** Open States writes nothing
  into it: no bills, no votes, no cosponsors, not even bills LegiScan lacks.
- **Where both sources hold a session, differences are logged, never resolved.** The overlap check (Task
  3.2 for WA, then once per state before its load) compares the two and writes a report: bills matched,
  bills in only one source, and for matched bills each member vote that differs (same person, same bill,
  same date, different position). Nothing picks a winner.
- **Filling gaps inside a LegiScan session is not decided here.** If the overlap reports show that
  Open States holds bills or roll calls LegiScan lacks in a useful number, a later amendment to this
  record may allow it. It would then also need the LegiScan importer to look up the cross-source key
  before it inserts, so the next weekly run does not add the same bill a second time.
- **If LegiScan later loads a session Open States already holds**, LegiScan wins. The Open States rows
  for that session are deleted in a migration that records their counts in its header, after an
  overlap check.
- Cosponsor rows have no `source` column. They take their source from their bill. The Open States
  importer writes cosponsors only on `openstates` bills, and LegiScan only on its own, so the bill is a
  reliable record of where a cosponsor row came from.

## 4. The `source` values

| Value | Written on | Meaning |
|---|---|---|
| `openstates` | sessions, bills, votes | loaded from the Open States bulk dump |
| `<st>-legislature` (`wa-legislature`, `ut-legislature`) | votes; sessions and bills only if Open States lacks them | read from the legislature's own site (Task 5.x), for roll calls Open States lacks |

- `<st>` is the lowercase two-letter state code, the same form as the state member id types in
  ADR 0009 (`mn-lrl`, `ga-member`).
- A `<st>-legislature` roll call on a bill Open States holds attaches to the `openstates` bill. Its
  `external_vote_id` is the legislature's own vote id or address, prefixed `<st>-legislature:`.
- The values already in use stay as they are: `legiscan`, `house-clerk`, `voteview` and others. No
  CHECK constraint lists the values. Code that filters by source names the values it reads.

## 5. Member matching

- Votes, the primary sponsor (`legislative_bills.sponsor_id`) and cosponsors attach to a politician
  **only through an `openstates` row in `essentials.legislative_politician_id_map` with a trusted
  `match_method`** (`seat`, `id_crosswalk`, `manual`), read through `loadMemberIds()`
  (`backend/src/lib/memberIds.ts`). The weekly `member-ids` step fills the map. ADR 0009 is the rule.
- **Never by name.** The surname matching inside `convert.py` is for the disk folders only. The
  database importer does not use it.
- **A person we do not hold is skipped** (Chris, 2026-12-04). No vote or cosponsor row is written for
  them, with or without a printed name. This includes:
  - a former member with no politician row;
  - a person whose Open States id is only in a `name` row of the map;
  - a vote Open States left without a person id (about 5.2M member votes from 2009 on).

  The bill itself is still stored. A primary sponsor we do not hold leaves `sponsor_id` null.
- Skipping is safe to undo. The dump keeps every person id. If a politician row and a trusted id are
  added later, re-running the importer for that session adds their rows, because every write is an
  upsert on the source's own ids.
- Each run reports, per session, how many votes and sponsorships it skipped and why. A count that rises
  for a sitting member is a gap in the id map, and Task ID-6's health check is where it gets fixed.
- A reason not to store rows without a politician, beyond size: `legislative_votes` is unique on
  `(politician_id, bill_id, session_id, external_vote_id)`. Postgres treats each null as distinct, so a
  null-politician row would never conflict, and a re-run would duplicate it.

## 6. Party

The importer never reads or stores party. Open States carries party on people and memberships; the
importer does not select those columns, and no table this record touches has a party column. This is
the antipartisan rule.

## 7. Disk IO

`legislative_votes` is on the "never aggregate" list, and the backfill grows it by about 69%. Any job or
script that reads these tables after the backfill reads by an index that **leads** with the column it
filters on. On 2026-12-04 those are:

| Table | Read by | Index |
|---|---|---|
| `legislative_votes` | `politician_id` | `idx_leg_vote` |
| | `session_id` | `idx_leg_votes_session` |
| | `roll_call_id` | `idx_leg_votes_roll_call_id` |
| `legislative_bills` | `(external_id, jurisdiction)` | `uq_leg_bills_ext_juris` |
| | `sponsor_id` | `idx_leg_bills_sponsor_introduced` |
| | **`session_id`** | **none yet: Task 3.1 adds it** |
| `legislative_bill_cosponsors` | `bill_id` | `uq_leg_bill_cosponsors` |
| | `politician_id` | `idx_leg_bill_cosponsors_politician` |
| `legislative_sessions` | `(external_id, jurisdiction)` | `uq_legislative_sessions_external_jurisdiction` |

- A filter on `source` alone has no index and reads the whole table. Combine it with `session_id` or
  `politician_id`.
- The importer reads one session at a time. The overlap check reads each source's rows of one session
  by `session_id`.
- Row counts and sizes come from the catalog (`reltuples`, `pg_total_relation_size`), never from
  `count(*)`.
- `EXPLAIN` (never `ANALYZE`) before any new read on these tables. After adding a job that reads them,
  run it once and check `extensions.pg_stat_statements`.
- Before the first load, drop the two duplicate indexes: `idx_cosponsor` (same as
  `uq_leg_bill_cosponsors`) and `idx_bill_ext` (same as `uq_leg_bills_ext_juris`). Together they hold
  about 150 MB.
- Load one state at a time, with a size check after each. If the database passes 45 GB before the
  backfill ends, move to Medium compute rather than cut history.

## Consequences

- Task 3.1 builds the importer to these rules, with a migration that adds the `legislative_bills
  (session_id)` index and drops the two duplicates, and starts `session-crosswalk.tsv` with WA.
- Readers that show a member's record (Stage 5 from Task 3.4, profiles) see both sources in one place.
  They do not need to know which source a row came from, except to show it.
- A sitting member's history is only as complete as the id map. A member with no trusted `openstates`
  id has no backfilled record until the map is fixed.
- Former members' votes are absent, so a roll call's stored rows are not its full tally. The tally
  lives in `yea_count` and `nay_count`, not in a count of rows.
- Subject tags for the old bills are Task 1.4's decision, not this one.
