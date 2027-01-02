# backend/migrations — occupancy, migrations and jurisdiction claims

Moved here from the root `CLAUDE.md` (2026-11-12) so that only sessions working on data, seeds and migrations
load it. Nothing was cut: the root file keeps a short pointer to each section. On 2026-12-01 the three long
sections here moved verbatim to `docs/agent-rules/` (occupancy, migrations, jurisdiction claims); this file keeps
a one-line headline for each rule and links to them. `backend/src/CLAUDE.md` imports
this file, because the read path needs the occupancy rules too.

## Officeholder occupancy — read this before seeding anyone

**`essentials.offices` is a SEAT** — district + chamber + title. It holds **no occupant**.
`offices.politician_id` was **dropped** (ADR 0002 phase 5, migration 1463). Occupancy is a dated row
in **`essentials.office_terms`**, resolved at read time.

Full rationale: [`docs/adr/0002-temporal-officeholder-terms.md`](docs/adr/0002-temporal-officeholder-terms.md).

🔴 **The full rules for reading, writing and sourcing a seat — with the measurements and the failure
behind each — are in [`docs/agent-rules/occupancy.md`](../../docs/agent-rules/occupancy.md). Read
it before any query or migration that touches offices, terms, vacancies or politicians.**

### Reading

- 🔴 **The two join directions do NOT carry the same guarantee.** Office-rooted (`och.office_id = o.id`) is one row per office. Politician-rooted (`och.politician_id = p.id`) fans out one row per seat held: it needs `DISTINCT ON (p.id)` or `LIMIT 1` under a chosen `ORDER BY`.
- `office_holders_as_of(date)` answers history and skips `| unverified <slot>` terms.
- 🔴🔴 **The view is mostly candidates, not officeholders** (~84.5k rows, ~9.7k evidenced). Filter `is_placeholder_occupancy = false` on `politician_occupancy_evidence`. ⚠ Never delete placeholder people.
- 🔴 **A vacancy is a row with a NULL `politician_id`, so `count(*) = 0` passes vacuously.** Count `och.politician_id`.
- ⚠ `unaccent` is not installed on prod. Never cache "current" in a column.

### Writing

- **An office with no `office_terms` row is invisible, and nothing errors.** Watch `essentials.offices_missing_terms`.
- 🔴 **Drift is a three-part measurement (`total / flagged / unflagged`); only UNFLAGGED is the baseline: 231** (lowered from 235 on 2026-12-10 by CA_0715; from 238 on 2026-12-05 by CA_0497 and CA_0517). A count above 231 unflagged is new drift. ⚠ The other two numbers move between sessions: gate a migration on the delta it creates. ⚠ Reading the total against the baseline raises a false alarm.
  - 🔴 **It falls only by seating a seat that was unflagged and unseated. Never lower it to match a measurement; never raise it at all**, least of all to clear a red.
  - ⚠ The flagged bucket is not audited; a stable 231 is not "occupancy is clean".
- 🔴 **An undated flag can be four kinds of thing** (real vacancy with or without a published date, a holder exists, awaiting its first election). 🔴 Unproven ones are a queue of singletons: check each against its body's own roster.
- 🔴 **Read what a source's date is a date OF before adjusting it** (last day served vs vacancy effective).
- 🔴🔴 **A seat awaiting its first election looks exactly like a vacancy: read its races first.** 🔴 A count can be right and mean something else.
- 🔴 **A complete, fully-seated chamber is the signature of a real vacancy.**
- 🔴 **Do not clear `is_vacant` on an unseated office to hide it from address search** — it turns the master-only reachability gate red.
- ▶ December 2026: seat the 20 first-election winners and delete the `CC_0299` descriptions. Date a vacancy when you establish it.
- 🟢 Maine is finished; open `backend/data/seed-me-municipal-2026/ROSTERS.md` before any Maine work. ▶ 2026-12-02: create the Mi'kmaq fourth tribal seat.
- 🔴 **Read the dated and undated flagged sub-buckets separately**, or a falling total looks like progress it is not.
- 🔴 **`seat_status` is derived from whether a holder resolved, never from `is_vacant`.** ⚠ 40 flagged offices still lack `vacant_since`.
- Address search de-dups on `OFFICE_DEDUP_KEY = 'o.id'` (one row per office). 🔴 The DISTINCT is load-bearing. 🔴 Politician-rooted reads need the inverse key. ⚠ A de-dup on the wrong column launders rows: diff rows, not counts. 🔴 Reasoning about a read path is not measuring it: ask the live endpoint.
- 🔴 **Merging two office rows is not deleting one.** Move the term first (`office_terms` cascades on delete) and repoint `politicians.office_id` (no foreign key).
- Seat with `essentials.seat_officeholder(office_id, politician_id, term_start, source)`; vacate with `essentials.vacate_office(office_id, first_vacant_day, source)`. Seating is a two-step by design.
  - 🔴 **`seat_officeholder` does NOT clear `is_vacant`.** Clear it in the same migration: `UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id = <office>;`
  - 🔴 **`seat_officeholder` REFUSES a NULL `term_start`** — it RAISEs. So "seat them with no date", which is the honest shape when nothing publishes one, cannot go through the helper: write a plain `INSERT INTO essentials.office_terms (…, term_start, start_precision, …) VALUES (…, NULL, 'unknown', …)`. Safe only when the office has no predecessor term, since the INSERT closes nothing (`CC_0589`, 8 rows).
  - ⚠ **It closes the predecessor at `p_term_start - 1`,** which is wrong whenever a VACANCY sat between the two. Close the outgoing term explicitly first, then seat; the helper then finds no predecessor and just inserts. `CC_0589` had a four-month pro-tem gap that the helper would have published as Ayers still sitting.
  - 🟢 **`office_terms` carries `office_terms_no_overlap EXCLUDE USING gist (office_id WITH =, daterange(term_start, term_end, '[]') WITH &&)`** — the database itself refuses two people on one seat, and two NULL/NULL terms count as overlapping. Do not write a post-verify gate for that case; no control can reach it.
- 🔴🔴 **A JUDGE *PRO TEMPORE* HOLDS NO SEAT.** It is the cover for a vacancy (Indiana Trial Rule 63), appointed by order and ended by order the day the real successor is sworn. A court's own directory prints a pro tem among its judges with nothing but a `, Pro Tem` suffix to tell you, so seating one publishes an outside senior judge as a sitting member and the roster looks like confirmation. ▶ Read the appointing order. `CC_0589` (Freese/Osborn, 26S-MS-343; Shaheed/Ayers, 24S-MS-110).
  - 🔴 **A roster that omits a name is not a date, and cannot source one.** The same 2026-11-30 Indiana directory omitted a judge who sits for another month and listed two new judges as magistrates six days after their appointment. It is authoritative for WHO SITS; it is not a term table.
  - 🔴 **`vacant_since` is the first EMPTY day — departure + 1.** A date copied off a source is usually one day early.
- 🔴 **Seating someone is half the job: their profile is the other half.** State `-- @profile-decision: complete | follow-up | no-newcomer — why` in the migration (`check:profile-decisions`, on PRs), then run the skill `complete-officeholder-profile`. Never hold a correction for a photo: `follow-up` is a normal answer.
- 🔴 **Lowering `essentials.allow_duplicate_name` needs `-- @duplicate-pair: <uuid>|<uuid>`** (or `none — why`) and a sourced verdict in `backend/data/duplicate-people-baseline.json`, in the same PR (`check:duplicate-pair-decisions`). Without it master goes red after the merge (CA_0819).
- Don't invent dates: use `start_precision => 'year'` or `'unknown'`. Don't write a vacancy span with an unknown start.
- 🔴 **`politicians.is_incumbent` was dropped (CA_0378).** Use `isIncumbentSql()` in `backend/src/lib/incumbency.ts`. 🔴 `check:occupancy` does not scan `backend/migrations/`, so a new migration naming it fails only at apply (`42703`).
- `politicians.valid_from` / `valid_to` / `office_id` are deprecated snapshots.
- 🔴 **`term_end IS NULL` is not "current".** Use date containment.
- 🔴 **Three places have no inbound foreign key** (`districts`, `chambers.government_id`, `politicians.office_id`): repoint before deleting and gate on the end state.
- 🔴 **An `external_id` collision seats the wrong person.** Assert the id is unseen, or that the matched row carries the expected name.

### Sourcing a seat from a roster or an election result

- 🔴 **A certified result is not a fact about who holds the seat.**
- 🔴 **A source can be authoritative for one field and stale for another.**
- 🔴 **"First elected" is not a term start.**
- 🔴 **A departed official's URL can serve their successor.** Assert the page names the person.
- 🔴 **The chamber's own roster outranks every aggregator.** 🟢 The legislative journal settles disagreements.
- 🔴🔴 **Namesakes reach production, and nothing errors.** Check against the body's own roster, and open the image.
- 🔴 **Ballotpedia's *Assumed office*, not *Appointed*, is the `term_start`.** 🔴 Its prose note can be stale while its table is current.
- 🔴 **"Shall be elected" may mean elected by the body.** Read who elects.
- ⚠ What a body publishes is a finding, not a search failure.

### The `is_vacant` trap

If a query filters `AND o.is_vacant = false`, that condition must constrain the **match**, not a
downstream join. Some offices carry a current term while still flagged `is_vacant`; filtering after
the match emits a **spurious all-NULL office row** for their holder. Use a derived join — see
`backend/src/lib/campaignFinanceSearchService.ts` for the worked example.

### Guard

```bash
npm run check:occupancy --prefix backend
```

Runs in CI on PRs. Catches references to the dropped column; it cannot catch a missing term row.

🔴 **Most seated terms have no `term_start`** (8,039 of 12,442 on 2026-12-03). A bare `term_start <= <date>` drops them all and nothing errors. Read `office_current_holder`, or write `(t.term_start IS NULL OR t.term_start <= …)` on one line. `npm run check:term-start --prefix backend` enforces this in CI.


## Migrations

🔴 **The full rules, with the incident behind each, are in
[`docs/agent-rules/migrations.md`](../../docs/agent-rules/migrations.md). Read it before you
number, write, dry-run or apply a migration.**

- Files live here as `NNNN_snake_case.sql` (or `CC_`/`CA_` namespaced). 🟢 **Ask the allocator for the number:** `npm run steward --prefix backend -- slot CC|CA|shared --purpose "..."`, and name the file at once.
- 🔴 **Counting by hand is not a fallback — it is the bug.** If the allocator is unreachable, stop and fix it.
- 🔴 **CI fails a migration whose slot its own author did not reserve** (`check:reservations`), shared `NNNN_` included. Grandfather ceilings `shared 1852 · CA 103 · CC 72` never move. An abandoned slot is never reused.
- `steward sync` (read-only; `--apply` writes) keeps the board honest. 🔴 It reports a file occupying an `abandoned` slot, which CI cannot see.
- 🔴 **Slot `state` tracks the slot, not the migration; `written` is terminal and never means "applied".** Only the data can say whether a migration ran. ⚠ Do not report a `written` slot as drift.
- `check:migrations` is still the auditor. 🔴 `git fetch origin` before trusting it.
- No `schema_migrations` table and no runner: each migration is applied once, by hand. Write it idempotent, end with a `DO $$ … $$` post-verify gate, and dry-run in `BEGIN; … ROLLBACK;` first.
- 🔴 **A migration that overwrites a value records the old value in its own header.** 🔴 Without it, the claim behind the overwrite can never be checked again (`CA_0335` cost a full production clone).
- 🟢 **Data changes run on Chris's Mac; code in the cloud** (2026-12-12; the `db migration` GitHub workflow is switched off). A cloud session writes the migration as `CA_PENDING_<name>.sql` outside `migrations/`, reads production with the `db:lookup` label, opens the PR and stops. A Mac session takes the slot and runs `npm run db:apply-public -- migrations/<file>.sql`: it refuses member data, dry-runs, then applies. 🔴 Only member data needs Chris's yes. Full flow: `docs/agent-rules/migrations.md` § "Where database changes run".
- 🔴🔴 **The dry-run and apply tools already exist** (`backend/scripts/dry-run-migration.mjs`, `apply-migration-file.mjs`). 🔴🔴 **One migration per file — never concatenate** (the dry run once committed the second one to prod).
  - 🟢 **They refuse a statement whose plan reads a whole big table, and time out at 30 s** (CA_0704 full-scanned `legislative_votes` 4 times). ▶ Filter with a literal `session_id` list, never a subquery over a temp table. Override, recorded in the output: `--allow-big-table-read "<reason>"`; `--statement-timeout 10min`. ⚠ DO blocks are not plan-checked.
  - 🟢 **After the commit, the apply tool runs `check:duplicate-people` and `check:body-completeness`** when the file writes people, seats or terms. A red there means APPLIED, with something to settle in the same PR: never apply again.
- 🔴 **"Applied to prod" is not "on master".** Check the PR, not just the data.
- 🔴 **`ev_api` cannot reach every schema** (`civic_spaces`): apply those through the Supabase MCP.
- Renumbering drifts filenames, comment cross-references and numbers already written into prod data.
- 🔴 **Per-author namespaces: Chris Cantrell → `CC_`, Chris Andrews → `CA_` (from `CA_0020`).** 🔴 Never resolve a namespace by the first name "Chris". 🔴 Decide the author before the number; if you cannot tell which Chris, ask. ⚠ Old `CA_` slots are mixed: read git history. Zero-pad, always cite the full slot, never retro-rename.
- 🔴 **Deleting from `inform.politician_answers` obliges a decision on the matching `politician_context` row, in the same migration.** Paste `_templates/answer_delete_context_guard.sql` and state `-- @context-decision:` (`check:answer-delete-guards`).
- 🔴 **Writing a `term_start` can contradict cached `race_candidates.is_incumbent`, and `check:incumbency` runs only after merge.** Paste `_templates/office_terms_incumbency_guard.sql` and state `-- @incumbency-decision:` (`check:office-terms-guards`). ⚠ Never answer it with `reconcile-incumbency.mjs --apply`.
- 🔴 **Merging two records of one person: the record with answers in a CLOSED season stays, whichever one is switched on.** Checklist: [`docs/agent-rules/migrations.md`](../../docs/agent-rules/migrations.md), "Merging two records of one person". Models: `CA_0875` (with answers), `CA_0873` (without).
- 🔴 **A migration that merges two people re-keys every baselined row of the merged-away id, and the master-only gates see it as new.** `backend/data/stance-source-baseline.json` keys on `<politician_id>:<topic_id>:<season_id>`, so a moved answer comes back as a row "not in the recorded backlog" with the count unchanged (`CA_0537` → Todd Warner, master red 2026-12-06, fixed by #1859). ▶ In the same PR, swap the old id for the surviving id in that file (`grep` the merged-away id), and run `npm run check:stance-sources --prefix backend` after applying.
- 🔴 **Never create a table or view in `public`.** The same file grants only what each role needs, enables RLS and adds policies (views: `security_invoker = on`). ⚠ A 42501 means a missing grant. 🔴 Never fix it with a bulk `grant … on all tables`.
  - 🔴 **CI's live-DB checks connect as `ev_ci_read`, a read-only login (`CA_0735`, secret `DATABASE_URL_CI_READ`), not `postgres`** (local `.env` is `postgres`, so a check passes locally and fails in CI). A table a new CI check reads needs `GRANT SELECT … TO ev_ci_read` in a new migration; a new schema also goes in `READABLE_SCHEMAS` in `backend/scripts/check-ci-login-readonly.mjs`. 🔴 **A CI check cannot write, not even inside a rolled-back transaction.** Plant a positive control in the query, as a parameter (`check-chamberless-orphans.mjs`), never with an UPDATE or DELETE. Granting `ev_api` DELETE for a control (`CA_0529`) was the old way; `ev_api` is no longer CI's login.

## Jurisdiction claims (the steward board)

Take a lease before working a place, a county or a state. 🔴 **The full rules are in
[`docs/agent-rules/jurisdiction-claims.md`](../../docs/agent-rules/jurisdiction-claims.md).**

```bash
npm run steward --prefix backend -- claim place:0642468 --label "Lomita occupancy"
npm run steward --prefix backend -- release place:0642468        # when you are done
npm run steward --prefix backend -- extend  place:0642468 --hours 4
```

- Scopes are `place:<geoid>` · `county:<fips>` · `state:<usps>`. A lease lasts 24 hours; `extend` renews from now.
- 🔴 **A lease that lapses mid-session fails silently** — watch `who` for `⏳ EXPIRES` and `✗ LAPSED`.
- ⚠ **Claims are advisory; only the exact string is structural.** Containment (a place inside a claimed county) is only a warning: read it.
- `--if-held warn` (default) claims nothing; `--takeover` is deliberate; `fail` stops; `skip` takes the first free scope.
- 🔴 **A lease belongs to (email, machine), not to a person.**
- An unreachable steward warns and continues, except `claim --if-held fail`.

## A migration that INGESTS GEOFENCE BOUNDARIES owes a warm-up (CC_0511, 2026-11-24)

Since `CC_0511`, every INSERT, UPDATE, DELETE or TRUNCATE on `essentials.geofence_boundaries`
bumps `essentials.geofence_version` through a statement trigger, and every bump makes every stored
overlap answer in `essentials.geo_overlap_pairs` superseded — correctly, but it means the next
visitor to any state pays the cold recompute. California is **3.3 seconds** cold, because branch 3
runs `ST_Intersection` against a 12,103-vertex outline.

🔴 **So a migration that writes boundary rows must warm the store in its own post-verify, the way
`load-state-tiger-boundaries.ts` does at the end of its run.** Neither a migration nor a loader can
invoke a Render cron job, so there is nothing else that will do it until the schedule next fires.

```ts
const { warmGeoOverlapPairs } = await import('../src/lib/geoOverlapWarm.js');
await warmGeoOverlapPairs();          // 53 G4000 seeds; a near no-op when nothing moved
```

⚠ **A migration that only READS boundaries owes nothing**, and neither does one that writes a
different table. The obligation follows the trigger, not the schema.
