---
name: onboard-jurisdiction
description: "Use after a body has been scouted (its SCOUT.md exists) and a reader can read its minutes, to take it from 'reader works on a branch' to 'the weekly local-record job writes its votes': member and seat lookup (db-lookup workflow), sourced term dates and duplicate cleanup (db-migration workflow), stand-in run, Mac dry run with the summary comparison, enabling the cities.json row, and watching the first live run. Triggers on: 'onboard', 'enable a county', 'enable a council', 'turn on the local record for', 'go live with', 'dry run the county'."
argument-hint: "\"Body name, place, state\" and its scope key (e.g. \"Monroe County Council, IN county:18105\")"
---

# /onboard-jurisdiction — run card

You take one local body from a working reader to a live weekly import. Scouting it is a separate job
(`/scout-jurisdiction`), and so is building its reader. This card covers the steps between.

**Status: draft (2026-12-12), written from one real run: Monroe County Council, IN (`county:18105`), PRs #2149
(reader), #2159 (term dates, CA_0708), #2169 (duplicates, CA_0715 to CA_0717) and #2195 (OCR of scans). Second body,
through step 5 and a drafted step 2: the MCCSC Board of School Trustees, IN (BoardDocs reader and its term-date
migration, PR #2220), the first body that is not a council; its lessons are in steps 1, 2, 5 and 6, Known gaps and
the traps table. Expect the learning step at the end
to change it.**

## Who can do which step

A cloud session cannot open a database connection. Two GitHub Actions workflows do it instead (since PRs #2224 and
#2230):

- **`db lookup`** (label `db:lookup`): runs the PR's `backend/lookups/*.sql` as the read-only login `ev_ci_read` and
  posts the rows on the PR. No approval. It reads only the tables granted to that login (`CA_0735`); a table it lacks
  fails with `42501`, and a new grant is a migration. 🔴 The repo is public: the rows are published, and member data
  is refused.
- **`db migration`**: open a PR that adds one draft migration and the workflow does the rest with no label and no
  click: it takes the number, rehearses (dry run, rolled back), has three reviewer agents check the header, merges
  and applies. 🔴 **Only a migration that touches member data (`backend/scripts/lib/member-data.mjs`) waits for
  Chris Andrews** (Chris's rule, 2026-12-12), and so does any PR the reviewers doubt (label `needs-chris`). Term
  dates and duplicate cleanup touch public data only, so steps 1 to 3 normally need nobody. Kill switch: label
  `db:pause` on any open issue or PR. Full flow: `docs/agent-rules/migrations.md` § "From a cloud session".

| Step | Where |
|---|---|
| 1. Member and seat lookup | cloud, with `db:lookup` |
| 2. Sourced term-date migration | cloud: research and draft; the workflow slots, rehearses, reviews, merges and applies. Chris only if the reviewers label it `needs-chris` |
| 3. Duplicate cleanup | the same as step 2, one PR per migration |
| 4. Job config (`cities.json`, `names.json`) | cloud |
| 5. Stand-in run and hand checks, `expected-summary.json` | cloud |
| 6. Dry run and the summary comparison | **Mac** (no workflow runs `county-dry-run.ts` yet) |
| 7. Enable the row | cloud drafts the PR; Chris merges |
| 8. Watch the first live run | **Mac** for the Render logs and `local-record:report` (it reads tables `ev_ci_read` is not granted) |

## Before you start

- `backend/data/local-record/<slug>/SCOUT.md` exists and its Traps section is current. Read it and the reader's
  `README.md` in full.
- Read `backend/migrations/CLAUDE.md` (occupancy and migrations) and `CLAUDE.md` § Verification. Every rule there
  applies; the steps below only point at them.
- Decide the migration author before any number: Chris Andrews is `CA_`, Chris Cantrell is `CC_`. Ask if you cannot
  tell.

## Steps

1. **Member and seat lookup (cloud, `db:lookup`).** Write the query as `backend/lookups/<date>-<slug>-seats.sql`
   and add the label `db:lookup` (`backend/lookups/README.md`). For the body's chamber, read `essentials.office_current_holder` office-rooted
   (one row per seat) and print, per seat: office id, chamber slug, `normalized_position_name`, holder politician
   id and full name, `term_start`, `start_precision`. Also search `essentials.politicians` for every surname the
   minutes masthead prints, to find namesakes. Record the result in `names.json` (politician id, the minutes'
   spellings as `variants`, `termStart`/`termEnd`) and in the `cities.json` row (`chamberSlug`,
   `seatPositionName`).
   - Link members **by id, never by name**. Monroe's database spelled two members differently from the minutes and
     held a seatless namesake ("Martha Hawk") with its own id.
   - Until the lookup is in, list every guessed key under `unverified` in the `cities.json` row: the job and the
     API both refuse such a row. Monroe's first guess (one chamber per seat, position "County Council") was wrong in
     both parts.
   - **Before writing the query, read every migration that names the body** (`grep -ril "<body>" backend/migrations`),
     newest last. The seats may not be where a council's are. MCCSC: CA_0127 put each seat in its own chamber,
     CA_0286 moved all seven onto one district and one chamber, and migration 264 renamed the departed member's
     politician row ("Brandon Shurr") to his successor's name, so the successor's id is the predecessor's row. For
     such a body, query office-rooted by district (`o.district_id = '<id>'`) as well as by chamber, and print every
     chamber slug and position name found.
   - 🔴 **A migration's own `STATUS` line can be stale. Production decides what was applied, not the header.**
     CA_0286's header says "DRAFT, NOT APPLIED"; Chris's lookup (2026-12-12) showed it applied, and with it the
     one-chamber layout that settled the question the cloud run had sent to Chris as a decision. Reading the
     migrations tells you what to ask; it does not answer it. Run the lookup (`db:lookup`) and plan nothing on a
     migration's status until its comment is in.
   - 🔴 **Print `normalized_position_name` for every seat, and check that it is the same on all of them.** The term
     loader and the API filter on (`chamberSlug`, `seatPositionName`) with `=`, so a seat whose position name is
     NULL or `''` is dropped and its member gets no votes, with no error. MCCSC: "Local School Board" on four seats,
     empty on three. Set the missing ones in the term-date migration (step 2), recording the old value, and have
     its post-verify run the loader's own query (MCCSC's V5).
   - **A body that is not a council:** also record how its seats are elected (by district, at large, or residency
     districts elected at large; `backend/src/CLAUDE.md` on districts in a seat's title).
2. **Term dates (cloud).** The job's term loader skips a term with a NULL `term_start`, so
   an undated member gets no votes and nothing errors. For each seated member, find the start of their **tenure** in
   the seat (ADR 0002), from the body's own record first (minutes of the swearing-in, a caucus result), else
   statute plus an election result, else news (Chris's ruling, 2026-12-10).
   - A re-elected member's tenure starts at their FIRST oath, not the latest one: one `office_terms` row per tenure.
     Read back through the body's January organizational meetings until each member's first oath appears (MCCSC:
     2021 to 2025). An appointee's tenure starts at the oath, not the vote that appointed them; minutes usually
     give both.
   - Minutes name a seat's district for appointments and vacancies, rarely for an election. Where a member's
     earlier term names no district, do not write it on the current seat: start at the first term the record ties
     to the seat, and say so in the source (MCCSC: Shurr's 2019-2022 term).
   - A departure date may not be in the minutes (MCCSC: the last meeting a member attended and the first meeting
     that calls the seat vacant are 13 days apart). Then read local news, and read what each date is a date OF:
     a resignation takes effect when filed with the proper officer, not when announced (Indiana: the circuit court
     clerk, IC 5-8-4-4). MCCSC's member wrote of his "intent" on March 13, and one paper turned that into "resigned
     March 13"; the board received the clerk's notice on March 19 and counted the vacancy from then, so that is the
     first empty day written. Never take a date from a search-engine summary; open the page.
   - No vacancy row for a gap whose first day is unknown.
   - **The slot is automatic.** Write the file as `backend/migrations/CA_PENDING_<name>.sql`, with `CA_PENDING` in
     every source string, and its read-back query as `backend/scripts/verify/CA_PENDING_<name>.verify.sql`. When the
     PR opens, the workflow reserves the number for the PR's author, renames both files to `CA_NNNN_<name>`, replaces
     every `CA_PENDING` inside them, commits, and rehearses in the same run. 🔴 Pull before your next commit; the
     comment lists any other file that still says `CA_PENDING`. Never number it by hand. ⚠ The rename commit starts
     no CI run, so the review waits for your next push.
   - 🔴 **The migration PR holds the migration and its read-back query and nothing else.** Any other file (the
     `names.json` dates, a baseline) stops the automatic merge and labels it `needs-chris`. Put those in the next PR.
   - The cloud can still watch every gate fail: a scratch Postgres (`/usr/lib/postgresql/16/bin`, run as the
     `postgres` user under `/tmp`) with a minimal copy of the tables the file touches and a `run.sh` of one-change
     tampers (MCCSC: `backend/data/local-record/mccsc-in/migration-controls/`). It is not production: the `db:rehearse`
     dry run is still the test.
   Write one migration (CA_0708 is the model): the old values in its header, the source per row, `start_precision`, the incumbency guard template, a
   post-verify gate, and a read-back query in `backend/scripts/verify/CA_NNNN_<name>.verify.sql`. Rehearse with the
   workflow: every push rehearses again (`dry-run-migration.mjs` against production, rolled back). Watch each gate
   fail first: push a one-change tamper, read the failed rehearsal comment, revert it. 🔴 Say in the header where the
   post-verify was watched failing (the commit or the run): the reviewers refuse a header that does not, and a header
   date or fact with no cited source. Once CI and the rehearsal pass, the review runs; if all three reviewers pass, the
   workflow merges and applies, and the apply comment is posted on the PR. A label `db:rehearse` re-runs a rehearsal.
   Copy the dates into `names.json` for the stand-in run, in a separate PR.
   - One migration per PR: the workflow refuses a PR that adds two (rule R1).
   - A migration that names member data (`public.users`, `app_auth`), or whose rehearsal measured a read of it, goes
     to `db-write-member` and waits for Chris; it gets counts and pass/fail lines only, with no error text. Debug a
     failing one on Chris's machine.
3. **Duplicate cleanup (cloud).** Look for: duplicate seat rows that carry the races (Monroe had
   four chamberless `18105-mcc-dN` offices, so no race met its incumbent); namesake politicians (merge with
   `politician_merges`, move stances, swap the merged-away id in `stance-source-baseline.json` in the same PR);
   missing or misspelled results. One migration per fix, each in its own PR, taken through the workflow
   (tamper first) as in step 2 (CA_0715, CA_0716, CA_0717 were done this way by hand on the Mac). Measure the drift numbers before and after and gate on the delta; lower a baseline
   only by what the migration earned.
4. **Job config (cloud).** The `cities.json` row stays `"enabled": false` until step 7. Set `holdFrom` (with
   `holdReason`) for any announced seat change the database does not hold yet (Monroe: Deckard leaves 2027-01-01);
   meetings from that date are recorded once as `held` and not read.
5. **Stand-in run (cloud).** The production code end to end, with the database replaced by a recording store:

   ```bash
   cd backend && NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt \
     npx tsx scripts/local-record/county-standin-run.ts --scope '<cities.json scope>' --all --now <YYYY-MM-DD> --twice \
     --summary data/local-record/<slug>/expected-summary.json
   ```

   The script runs the reader the `cities.json` row names (`--scope`, default Monroe County); add `--reread-scans`
   for a reader with OCR. It does not need the row enabled. A `names.json` member with no politician id yet stands in
   as `standin-<key>`; a body whose terms are not in the database yet can give stand-in-only dates in `names.json`
   (MCCSC's `standIn` block says where each came from). Say in the PR that the stand-in's terms are not the job's.

   - Run it **without `--cache`** for the committed summary: a measurement of OCR must run OCR.
   - Hand-check against page images (render with pdfjs at about 110 dpi and read them): every roll call of at least
     three files, and every roll call whose result changed since the last committed summary. Report any vote that
     disagrees. For an HTML reader (BoardDocs), hand-count from the text (`grep` over the file, or read it), never
     from the parser's own output.
   - **Read every exception the run records, one by one, before calling the reader done.** On MCCSC the first run
     recorded 29; 12 of them were the reader's own matching rule (the two records name different movers for one
     vote), not the minutes. A count of exceptions says nothing about which kind they are.
   - `--twice` must report no new exceptions and "control ok" on the second run.
   - Commit `expected-summary.json` with the PR. Record the `--now` you used in the PR body.
   - OCR'd scans read differently on ARM, so when the body has scans also make `expected-summary-arm64.json` for
     Chris's Apple Silicon Mac: the same command on a GitHub `ubuntu-24.04-arm` runner, Node `backend/.node-version`,
     through a temporary workflow that uploads the summary as an artifact (PR #2195 did this; remove the workflow in
     the same PR). Compare the two summaries and explain every difference before committing them.
6. **Dry run and comparison (Mac).** The real write against production, in one transaction that is rolled back:

   ```bash
   cd backend && npx tsx scripts/local-record/county-dry-run.ts --scope '<cities.json scope>' --all --now <same date as step 5> --summary /tmp/mine.json
   npx tsx scripts/local-record/county-summary-compare.ts <the expected summary the dry run printed> /tmp/mine.json
   ```

   Run it on the job's Node major (`backend/.node-version`); for a reader with OCR both scripts refuse another one,
   because pdfjs renders scans differently from Node 26. The dry run refuses while `cities.json` lists unverified
   fields, while a `names.json` member has no politician id, and while a member has no dated term. The dry run prints which expected summary fits this CPU (`expected-summary.json`
   on x64, `expected-summary-arm64.json` on Apple Silicon).

   Exit 0 means every meeting agrees on every field. For each difference: if `ocrTextSha256` differs, the OCR engine
   read the page differently on the two machines; run `npx tsx scripts/local-record/ocr-fingerprint.ts` on both to
   see whether the page images or the engine differ. If it is equal, the same text was treated differently, so look
   at terms, ids or the database state (a `not_seated` record means `names.json` and `office_terms` disagree).
   Afterwards check `extensions.pg_stat_statements` for the run (`shared_blks_read`, `temp_blks_written`).
7. **Enable the row (cloud drafts, Chris merges).** One PR that only sets `"enabled": true`, citing the comparison
   result. The first live run fails once, on the new exceptions it records (every refused roll call and each scan
   problem is a new record); the second run must raise nothing new.
8. **Watch the first live run (Mac).** The job runs as one step of `ev-jobs-legiscan` (Render, 1 CPU, 2 GB; OCR
   peaks near 1 GB per file). Read the job log for the per-meeting summary and memory, then
   `npm run local-record:report --prefix backend` for the open exceptions. Compare the run's written totals with
   `expected-summary.json`. After an OCR change, re-read older refused scans by hand:
   `node dist/jobs/run.js local-record-reread-scans` (`LOCAL_RECORD_DRY_RUN=1` first).

## Known gaps

- **The shared parts of a minutes reader still live in `monroeCounty/`.** The stand-in and dry-run scripts pick the
  reader from the `cities.json` row since PR #2220, and the BoardDocs reader writes through the county store
  (`sqlStore.ts`, `recordingStore.ts`), reports in its shape and uses its summary (`summary.ts`, whose `kind` still
  reads `monroe-county-run-summary`). It imports them from `monroeCounty/` rather than copying them; moving them to a
  shared folder is a rename-only PR of its own.
- **The seat keys assume one chamber and one position name.** `loadCouncilTerms` (job) and the API's council record
  read seats by one `chamberSlug` plus one `seatPositionName`. A body whose seats sit in several chambers, or carry
  different position names, cannot go live until the data or both readers change. (MCCSC looked like the first case
  from the migrations; production showed one chamber, and three seats with no position name, fixed in data.)
- **The summary carries no politician ids.** `expected-summary.json` counts votes per meeting, so a member mapped to
  the wrong id, or every member still on a stand-in id, compares as "no differences". Check ids separately: count
  the votes per `politicianId` in the stand-in run's `--out` file (MCCSC: six members 163 each, Jester 132, Shurr 24,
  and 7 roll calls with neither while District 7 was empty).
- **The summary and the recording store key meetings by date.** Two meetings on one day (a work session and a
  special meeting) would both be read, but the summary comparison keeps one.

- **Refused roll calls have no review path yet.** Each one is an open exception (`OCR roll call not clean …`,
  `unparsed_roll_call`) with the verbatim text and causes in its detail, but nothing lets a person confirm a reading
  and import it. Monroe has 140 on the 2026-12-11 listing (`totals.refused` in `expected-summary.json`). Planned: a `triage-import` skill.
- **Seat changes need a person.** A departure or appointment is a term-date migration plus removing `holdFrom`;
  nothing detects it except the roster check refusing a masthead that no longer matches.
- **Re-reading older scans is by hand** (`local-record-reread-scans`); the weekly job re-reads only the last 90 days.
- **The OCR text depends on the engine build and machine.** The job forces one build (`OCR_CORE_BUILD`), and CI pins
  OCR text byte for byte on x86 Linux. A different machine is checked only by step 6's comparison.

## Learning step (required, last)

List every surprise from this run. For each, write where it belongs, then make the edit in the same branch:

| The lesson applies to | Put it in |
|---|---|
| Every body | this skill |
| Every body on the same software or host | that reader's notes file |
| Only this body | its `SCOUT.md` § Traps |

Report the list and the edits to Chris. A lesson that changes a step of this skill goes in a PR he reviews.

## Known traps (from runs so far)

| Trap | Seen at | What to do |
|---|---|---|
| A member with no dated term gets no votes, and nothing errors | Monroe County IN | The term loader skips NULL `term_start`. `county-dry-run.ts` refuses to run until every `names.json` member has a dated term; date them first (step 2) |
| The seats that carry races are not the seats that carry terms | Monroe County IN | Four chamberless duplicate offices held the 2026 races, so `is_incumbent` was false for sitting members. Check both in step 1; move races onto the real seats before deleting duplicates (CA_0715) |
| A namesake with no seat has its own politician id | Monroe County IN | "Martha Hawk" vs "Marty Hawk". Take the id from the seat's term, merge the namesake (CA_0716), and swap the id in `stance-source-baseline.json` in the same PR |
| The same OCR'd scan reads differently on another machine | Monroe County IN | Chris's Mac (Apple Silicon, Node 26) wrote 345 roll calls where x86 Node 22 wrote 348. Not the tesseract.js build (measured identical): pdfjs draws glyph paths as Float16 on Node 26, and ARM renders one plain scan differently. Run the dry run on the job's Node (`backend/.node-version`; the scripts refuse another major) and compare with the expected summary for your CPU (the script prints which). Never accept a difference without reading it |
| A dry-run "match" is only as good as the comparison | Monroe County IN | Comparing totals by eye missed which meetings differed. Use the summary files and `county-summary-compare.ts`, which compares every field of every meeting |
| A stand-in run on a cache measures the cache | every body | `--cache` reuses OCR by file and engine, and BoardDocs downloads by request. Commit only a summary from a run without it |
| An older migration renamed a departed member's politician row to the successor | MCCSC IN (264: Shurr → Jester) | The successor's id is the predecessor's row and may carry his old terms. Never map the predecessor's printed name to it; give him his own row or leave his votes refused |
| Every term of the body has a NULL `term_start` | MCCSC IN (CA_0136, CA_0286) | No vote is placed and nothing errors. Step 2 applies to every member, not to newcomers only |
| A migration header says "DRAFT, NOT APPLIED" and it was applied | MCCSC IN (CA_0286) | The cloud run planned a loader change around the header. Ask Chris for the production lookup before planning around any migration's status (step 1) |
| Some seats have no `normalized_position_name` | MCCSC IN (D1, D3, D7) | The loader drops them with no error. Print it per seat; set it in the term-date migration; post-verify with the loader's own query |
| The stand-in summary matched, with every member on the wrong id | MCCSC IN | The summary has no ids. Count votes per id in the `--out` file (Known gaps) |
| The allocator needs `DATABASE_URL`, which the cloud lacks | MCCSC IN | Commit `backend/migrations/CA_PENDING_<name>.sql`; the workflow takes the slot and renames it when the PR opens (step 2) |
