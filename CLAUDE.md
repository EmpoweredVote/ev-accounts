# ev-accounts — working notes

Load the ev-primer skill before writing code; use ev-designer for any UI work.

Conventions that are not obvious from the code and that are expensive to get wrong. Keep this short;
if something needs a page, put it in `docs/` or an ADR and link it here.

## How to report

Report in plain English. Readers are smart non-developers.

- Lead with the answer or result. Then give only the detail needed to act on it.
- Short sentences, one idea per sentence, active voice. No idioms, metaphors, or filler.
- Use a plain word instead of a technical term when one exists. When you must use
  a technical term, define it in a few words the first time.
- Make each reply as long as the question needs, and no longer. Do not repeat
  what you already said.

This controls chat replies only. It does not control the style of the files you write —
docs, code comments, commit messages, and page copy follow this repo's own conventions.

## This repo is public: what stays out of GitHub text

Anyone can read this repo. The rule covers commit messages, branch names, pull request titles and
descriptions, comments, reviews and issues. Leave out:

- **Names and quotes of staff.** Write "approved" or "decided on <date>", not who said it or their words.
- **Links to Claude sessions.** Do not add a `Claude-Session:` line or a `claude.ai/code/session` link,
  even when a tool's default attribution asks for one. The `Co-Authored-By` and "Generated with" lines may stay.
- **Paths on somebody's computer**, such as `/Users/...` or a local planning folder.
- **Draft wording of questions and answers** that voters do not see yet. Name the topic and the revision instead.

Say what changed, why, and how it was checked. Old text stays as it is: do not edit it or rewrite history.

## Officeholder occupancy — read `backend/migrations/CLAUDE.md` before seeding anyone

`essentials.offices` is a SEAT and holds no occupant; occupancy is a dated row in `essentials.office_terms`, read
through `essentials.office_current_holder` (ADR 0002). The full rules — reading in both join directions, the
three-part drift measurement and its 231 baseline, seating and vacating helpers, sourcing a seat, the `is_vacant`
trap — moved to [`backend/migrations/CLAUDE.md`](backend/migrations/CLAUDE.md) (loaded automatically under
`backend/migrations/` and `backend/src/`). 🔴 Read it before any query or migration that touches offices, terms,
vacancies or politicians. Its hardest traps, in one line each:

- An office with **no `office_terms` row is invisible**, and nothing errors.
- A politician-rooted join on the view fans out one row **per seat held**; it needs `DISTINCT ON (p.id)`.
- `count(*)` on the view counts vacancies too: **count `och.politician_id`**.
- `seat_officeholder` does **not** clear `is_vacant`; clear it in the same migration.
- `politicians.is_incumbent` is gone (CA_0378): read incumbency with `isIncumbentSql()` (`backend/src/lib/incumbency.ts`). **Never raise the drift baseline.**

## Migrations — read `backend/migrations/CLAUDE.md` first

The full rules moved to [`backend/migrations/CLAUDE.md`](backend/migrations/CLAUDE.md). The ones that bite first:

- 🟢 **Ask the allocator for the number; never count:** `npm run steward --prefix backend -- slot CC|CA|shared --purpose "..."`.
  CI fails a migration whose slot its author did not reserve.
- 🔴 **Decide the author before the number.** Two people here are called Chris: Cantrell → `CC_`, Andrews → `CA_`.
- 🔴 **The dry-run and apply tools already exist** (`backend/scripts/dry-run-migration.mjs`, `apply-migration-file.mjs`).
  **One migration per file — never concatenate.**
- 🔴 **A migration that overwrites a value records the old value in its own header.**
- 🔴 **Never create a table or view in `public`**; grant, enable RLS and add policies in the same file.
  - 🔴🔴 **ON `essentials`, RLS IS NOT BELT-AND-BRACES — IT IS THE ONLY BELT.** `ALTER DEFAULT
    PRIVILEGES` there already grants **`anon` and `authenticated` SELECT, and `ev_api`
    `arwd` (including DELETE), on every new table**, before any migration says a word
    (`{anon=r, authenticated=r, ev_api=arwd}`, measured on prod 2026-11-20 by `CC_0457`). So a
    new table in that schema **is readable by `anon` from the moment it exists** unless the same
    file enables RLS, and nothing errors if it does not.
  - ⚠ A consequence worth knowing when you read an old migration: **a `GRANT SELECT ... TO
    ev_api` block there is largely decorative** — the role already holds more than it lists.
    If you mean a role NOT to have something, `REVOKE` it explicitly and say why.

## Working alongside other sessions

Several sessions and machines write into this repo at once. 🔴 **The full rules, with the evidence
for each, are in [`docs/agent-rules/coordination.md`](docs/agent-rules/coordination.md) — read it
before you create, merge or remove a worktree or branch.** Design:
[`docs/superpowers/specs/2026-09-04-steward-coordination-design.md`](docs/superpowers/specs/2026-09-04-steward-coordination-design.md).
Jurisdiction claims (`steward claim place:… | county:… | state:…`) are in
[`backend/migrations/CLAUDE.md`](backend/migrations/CLAUDE.md) § "Jurisdiction claims".

- 🔴 **Two branches editing the same file is the collision no claim or slot can see.** The hot files are the generic loader and `PROGRAM.md`. `steward who` reports branch drift and text conflicts at session start; ▶ merge the base early, in that branch's own worktree.
- 🔴🔴 **A duplicated registration (same `vi.mock`, import, route or handler in two places) is not a text conflict.** ▶ Run the tests after a merge git called clean.
- 🔴 **One session owns a worktree.** Commit only from your own: `git worktree add -b <branch> <path> origin/master`. Never `checkout` or `switch` in a worktree you did not create.
  - 🔴🔴 **Never RUN CODE out of a worktree you did not create.** Make yours stand alone (`npm ci` in `backend/`, a byte-compared copy of `backend/.env`) and run tools from `backend/`. 🔴 The failure is silent, not loud.
  - Read the SessionStart lines `🔴 HEAD MOVED` and `⚠ another session was last seen` before touching anything. A worktree row is a marker, not a lease.
- 🔴 **Commit with an explicit pathspec**: `git commit -F msg -- <path>`. Install the pre-commit hook once per clone: `npm run install:hooks --prefix backend`. It warns and never blocks. 🔴 Linked worktrees run the main checkout's copy of the hook.
- 🔴🔴 **Before any `git worktree remove`, scan for a `node_modules` junction — removal deletes straight through it.** `check:deletable` does not check this. ▶ Do not plant junctions.
- **Before deleting a worktree or branch**, run `npm run check:deletable --prefix backend -- <path>` (exit 0 = safe, exit 1 = do not delete). 🔴 It plants its own positive control and refuses a verdict when its scan is blind.
- 🔴 **Run a positive control on any detector that reports "nothing found."** See Verification rules below.

## Verification rules that each cost a real failure

Every rule here is in the file because skipping it broke something. 🔴 **The full text, with the
failure behind each rule, is in [`docs/agent-rules/verification.md`](docs/agent-rules/verification.md).
Read it before you build a gate, a control, a parser or a fetcher, or before you report a finding.**

- 🔴🔴 **A uniform answer is a broken detector until a positive control passes — and the control must be watched failing first.**
  - ⚠ A control proves a verifier can fail, not that it reads the right rows: check the count it examined.
  - 🔴 **A tamper that did not apply is a control that proved nothing, and it looks like a pass.** Assert the tamper is present first.
  - 🔴 **A control can fail correctly, for the wrong property, and still miss the defect.** Pin the defect's mechanism.
  - Change one thing per tamper.
- 🔴🔴 **A gate no control reaches is untested, and two gates catching one fault hide it.** Track which gate each control fires on.
- 🔴🔴 **A union or coverage gate cannot see which version of a map it has.** Only named-place membership separates two vintages.
- 🔴🔴 **A flat control tests nothing, and a control derived from the data under test moves with the defect.**
- 🔴🔴 **A control set uniform in a property the detector depends on cannot test that property.** List what fixtures hold constant; add one that varies it.
  - 🔴 **Two detectors can be complementary, not redundant, and geometry decides which.**
  - 🔴 **A predicate of several `&&` conditions fails for one reason and prints none.** Print every row scanned, not only hits.
- 🔴🔴 **A count of events throws away the measurement of the events, and the measurement is usually the answer.**
  - ⚠ A tuning pass needs the whole corpus, not the set that prompted it.
  - 🔴 **Two gates over one corpus are not redundant when they ask different questions.**
  - 🔴 **A flagging gate needs its backlog written down as defects, not as acceptances** (keyed on url + sha256).
- ⚠ A uniform probe result can be a property of your sample, not of the data.
- ⚠ A percentage column may be counting blanks in its denominator.
- 🔴 **A master-only gate cannot vet the merge that trips it.** Carry the check into the migration's own post-verify.
  - 🔴🔴 **Applying a migration before its read-path code merges holds that gate red for everyone.** 🔴 Never raise the baseline to clear it; land the migration and its `X…` layer registration together.
- 🔴🔴 **A truncated display manufactures findings that look like duplicates.** Print the field at full width, or read the stable key.
  - 🔴 **A normalisation step manufactures the same shape** (for example undecoded HTML entities).
- 🔴🔴 **PDF text has no rows: pair it by coordinates, never by stream order.** 🔴 It fails with real values in the wrong places.
  - 🔴 **Check the figures against a second document and close the arithmetic.**
  - ▶ Rendering a page to an image is an independent control.
- 🔴🔴 **Bound a parse by the document's own structure (its table of contents), never by a blacklist.**
- 🔴🔴 **A predicate reads the shape of a value, never what the value is.** `GROUP BY` and read real rows before acting, above all before deleting.
  - 🔴🔴 **A count of matching rows is not a claim about which row.** Assert the discriminating field.
- 🔴🔴 **A substring test on a narrative field tests nothing.** A citation is a claim about the front of the field: `LIKE 'prefix%'`.
- 🔴🔴 **A recovery key that is a `LIKE` on a prose column is poisoned by a cross-reference.** Name sibling files in the header only.
- 🔴🔴 **Green CI is not "the server boots".** Boot the built artifact against a dead `DATABASE_URL`; `npm ci`, not `npm install`.
- 🔴🔴 **Put the diagnostic where the process can still reach it.** ⚠ A green run can be a no-op.
- 🔴🔴 **`WebFetch` fabricates names and dates and formats them as quotations.** Use it to locate; never source a name, date or count from it.
- 🔴 **A clean HTTP 200 lies in at least five ways.** Assert on content, never on status alone.
- 🔴 **A WAF rejection can be HTTP 200 or 202**, so never judge a fetch by `r.ok`.
  - 🔴 **A `User-Agent` alone is not "a browser".** Send the whole header set (worked set in `CC_0424`) before escalating to Playwright.
- ⚠ Read the body of a 503 before calling a host dead.
- ⚠ A publisher's own hub can serve a superseded map.
- 🔴 **One denied command is not a blocked path.** Try another shape; never print a secret's value.
- ⚠ A workaround sized in units of a bug outlives the fix. 🔴 `NODE_OPTIONS` applies to the build: a job's heap flag goes on its start command.
- Image sourcing is measured, not eyeballed.

## Never aggregate the big tables in production

E.V Backend runs on the Small compute size, which has a daily Disk IO budget. One whole-table read of a large
table uses gigabytes of it; in November 2026 audit scripts and ad-hoc counts used it up (ev-cto decision 0038).

- 🔴 **Never run `count(*)`, `sum()`, `count(DISTINCT …)` or any other unfiltered aggregate in production on:**
  `transparent_motivations.contributions` (~19 GB per scan), `treasury.budgets`, `treasury.budget_categories`,
  `treasury.transactions`, `essentials.legislative_votes`.
- 🔴 **A filter only saves reads when an index LEADS with the filtered column.** Postgres 17 cannot skip into the
  middle of a composite index, so a filter on its second or third column still walks the whole index. Measured
  2026-11-13: a `legislative_votes` count `WHERE session_id = …` read all 1.5 GB of `idx_leg_vote`
  `(politician_id, bill_id, session_id, …)` and timed out. `EXPLAIN` (never `ANALYZE`) before running a filtered
  read on a big table. `legislative_votes` filters well on `politician_id` and, from CA_0386, `session_id`.
- **Row estimate:** `pg_class.reltuples`; distinct counts: `pg_stats.n_distinct`. **Sample:** `TABLESAMPLE SYSTEM (1)`.
- **Campaign-finance totals:** read `transparent_motivations.contribution_totals` (CA_0379, refreshed daily after
  `fec-burst`). **Whole-table work on contributions:** use the local FEC mirror
  (`backend/scripts/033-fec-mirror-bootstrap.ts`), not production.
- **Never page a function that scans a whole table with PostgREST `.range()`** — every page re-runs it. Page by key.
- 🔴 **Read `contributions` donor fields through `backend/src/lib/contributionFields.ts`, never `raw_record->>'…'`.**
  CA_0380 moved every key anything reads into typed columns, and the Part D copy (ev-cto 0038) stops keeping FEC's
  `raw_record`: a new direct JSON read returns NULL for ~28M FEC rows after that.
- After adding a script or job that reads the database, run it once and check `extensions.pg_stat_statements`
  (`shared_blks_read`, `temp_blks_written`).
- 🟢 **Guards (2026-12-10, after CA_0704 read ~22 GB):** `dry-run-migration.mjs` and `apply-migration-file.mjs` EXPLAIN
  each statement and refuse a whole-table read of the tables above (list: `backend/scripts/lib/big-table-plan-guard.mjs`),
  and run with a 30 s `statement_timeout` (`--statement-timeout 10min`). Deliberate read: `--allow-big-table-read "<reason>"`,
  printed in the output. ⚠ DO blocks and reads inside functions are not plan-checked: EXPLAIN them by hand. job-health
  emails any query that read > 1 GiB since the day before (rule (l), CA_0706). `DB_STATEMENT_TIMEOUT=30s` opts a script
  on the shared pool in.

## Repo facts worth knowing — in `backend/src/CLAUDE.md`

Moved to [`backend/src/CLAUDE.md`](backend/src/CLAUDE.md): antipartisan party storage, FIPS vs USPS in
`geofence_boundaries.state`, `(mtfcc, geo_id)` as the real key, the landing-chip vs address-search split, Supabase
Storage headers and hostnames, the `ev_api` role, `districts.geo_id` and `district_type` as routing keys, shared
custom layers, multi-member statewide bodies, and non-residency seats (ADR 0003). 🔴 Read it before writing a query
or a seed that touches districts, geofences, storage or credentials.

## Bill texts: ask our store, never the state's site

🔴 Need the text of a state or federal bill, for any reason? `npm run bill-text --prefix backend -- get <STATE-KIND-NUMBER-YEAR> --out <abs dir>`.
It reads the shared copy (`essentials.bill_text_documents`, CA_0776) and downloads only what nobody has fetched before. Never
`curl` or WebFetch a bill, and never call LegiScan `getBillText`. `marks: NOT KNOWN` never means "no changes". Rules:
`.claude/skills/season-topic-prep/SOURCE-STORE.md` § "Bill texts".

## Web pages read for research: one private store

🔴 Before a web search about a person: `npm run page --prefix backend -- find --words "<regex>" --person <id>`. Save every page with
`npm run page --prefix backend -- save --url <address> --topic <key> --people <id>`, never with a script of your own. Cite the original
address, never our copy. Rules: `.claude/skills/season-topic-prep/SOURCE-STORE.md` § "Web pages".

Need council, county or school-board votes, minutes or files? `npm run council --prefix backend -- "<Place, ST>" --words "<phrase>"`: it looks in our own documents, then in the
place's record system, and its last line says what was and was not read. Never a fetch script of your own (`SOURCE-STORE.md`, § "Council, county and school-board records"). Only our own
documents: `npm run local-record:documents --prefix backend -- --scopes`.

## Compass chairs are five distinct stances, not a polarity rating

**To seat a politician in a chair you need evidence describing THAT chair, with sources.** 🔴 **The
full rules and rulings are in [`docs/agent-rules/compass-chairs.md`](docs/agent-rules/compass-chairs.md).
Read it before any work that seats, blanks, rewords or reads a chair.**

- Evidence of direction alone does not pick the chair; a bill citation proves direction, not magnitude. ⚠ "The least extreme option" is a tiebreaker, not evidence. A blank spoke is correct.
- **Never assume polarity.** Read each ladder from `inform.compass_stances`; some topics run the other way or are off-axis.
- A re-sourcing pass that cites sponsorship must refuse any row at the anti pole.
- **Gate:** run `node backend/scripts/audit-chair-evidence.mjs --check <rollback.json>` before committing any migration that sets a chair.
- **Draft seasons (`--season open|draft|<uuid>`):** pass the same value to every step. 🔴 **Voters must not see draft rows**: every reader excludes draft or declares `@draft-reads: ADMIN-ONLY`.
- **A blank is `value = 0`.** Displays and averages exclude it; "did research happen" counts keep it and say so with `-- @zero-scope:` (not gate-enforced). Put the filter outside the newest-season collapse.
- **Rewording a seated chair:** a clarifying rewording keeps seats; a material rewrite needs a re-audit against the new wording.
- **Scope (ruling 2026-10-06):** every level is asked every topic unless excluded (judges, school boards, local-only topics). A record needs a lever; own words can seat where none exists. 🔴 **An own-words chair is a separate reliability stratum**: it stays in review until its topic passes its own blind check (passed: `voting-rights`, `gun-policy`, `ranked-choice-voting`, `homelessness-response`, `border-security`, `education-library-books`, `2020-election`, `abortion`, `fossil-fuels`, `healthcare`, `same-sex-marriage`, `school-vouchers`, `campaign-finance`).

## Render settings live in ev-infra

This repo's Render services (`ev-accounts-api`, `ev-accounts` (admin), `empowered-vote-app` and the seven `ev-jobs-*` cron jobs) are managed by the Render Blueprint in
[`EmpoweredVote/ev-infra`](https://github.com/EmpoweredVote/ev-infra) (`render.yaml`).

- Build and start commands, rewrites, headers, custom domains, plans, cron
  schedules and build filters change **only through a PR to ev-infra**. Render
  syncs its `main` branch automatically.
- A setting changed in the Render dashboard is **undone on the next sync**.
- Env var **values** are the exception: set them in the Render dashboard. Add a
  new variable's name to ev-infra (with `sync: false`) so the record stays complete.
- Do not add a `render.yaml` to this repo. Render does not read it.
