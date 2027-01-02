# Migrations

Moved verbatim from `backend/migrations/CLAUDE.md` § "Migrations" on 2026-12-01, to cut the tokens loaded by every session that touches `backend/`. That file keeps a one-line headline for each rule and links here; **this page is the full text and the evidence.** Edit rules here, and keep the headline there in step.

- Live in `backend/migrations/`, numbered `NNNN_snake_case.sql`.
- 🟢 **ASK THE ALLOCATOR FOR THE NUMBER. DO NOT COUNT.**

  ```bash
  npm run steward --prefix backend -- slot CC --purpose "what this migration does"
  #  -> CC_0073
  ```

  It reserves the slot atomically in `steward.migration_slots`, whose `PRIMARY KEY
  (namespace, num)` makes double allocation *impossible*; callers serialise on an advisory
  lock. Proven on prod: two simultaneous calls returned `CC_0071` and `CC_0072`.
  **Name the file that number straight away.** The old `CC_wip_` draft-then-rename-then-recount
  dance existed only because counting was unreliable. It is no longer needed.
- 🔴 **COUNTING BY HAND IS NOT A FALLBACK — IT IS THE BUG.** A number another session has
  *decided* to use is invisible until it pushes, so no scan can ever see it. That is the 1681
  collision, and on 2026-09-04 two of Cantrell's sessions came within one step of it **twice**
  with the correct procedure followed both times. If the allocator is unreachable, **stop and
  fix that** rather than reading the max.
  Design: [`docs/superpowers/specs/2026-09-04-steward-coordination-design.md`](../../docs/superpowers/specs/2026-09-04-steward-coordination-design.md).
- 🔴 **CI NOW FAILS A MIGRATION WHOSE SLOT NOBODY RESERVED** — job "migration reservations",
  `npm run check:reservations --prefix backend`. Every migration file added on a branch must sit
  in a slot reserved by *its own author*; reserved by someone else is the collision, caught
  before merge.
  - **This applies to the shared `NNNN_` sequence too.** Ask for one with
    `npm run steward --prefix backend -- slot shared --purpose "..."`. The line that used to say
    "keep taking the next free number there exactly as before" is gone: 1681 happened *in that
    sequence*, so exempting it would be enforcement theatre.
  - **Slots at or below these ceilings are grandfathered** and need no reservation:
    `shared 1852 · CA 103 · CC 72`. They are `max(num)` per namespace at the moment of the seed,
    so everything above them was numbered while the allocator was available. **The ceilings do
    not move** — raising one grandfathers a number somebody took by hand.
  - An **abandoned** slot is not reusable: ask for a fresh one. A number nobody can explain the
    abandonment of is worse than a hole, and holes are free.
  - It **skips green without `DATABASE_URL`** (forks) and **degrades green** if the steward is
    unreachable, printing why in both cases. The ref scan below still runs, and needs no database.
- **`npm run steward --prefix backend -- sync` keeps the board honest.** Read-only; `--apply`
  writes. It promotes a reservation to `written` once its file exists on a ref — without it a
  used reservation shows as outstanding for ever, which is how `CC_0074` sat on the board while
  its migration was already on master. Worth running after a merge.
  - It **reports and never writes** three things: a reservation over 14 days old with no file,
    a filename that disagrees with git, and 🔴 **a file occupying an `abandoned` slot** — someone
    reused a dead number. `check:reservations` only sees files *added on a branch*, so that last
    one is the path CI cannot watch.
  - Nothing is abandoned on a timer. 14 days is a **reporting** threshold; long branches are
    normal here, and a wrong write costs a migration.
- 🔴 **`state` TRACKS THE SLOT, NOT THE MIGRATION — there is deliberately no `applied` state.**
  The CHECK allows exactly `reserved`, `written`, `abandoned`, and **`written` is TERMINAL**: it
  means *the file exists*, never *the SQL ran*. `CC_0070_steward_schema.sql` says why in the table
  comment — this repo has **no `schema_migrations` table and no ordered runner**, each migration is
  applied once by hand, so nothing can observe that one ran and a column claiming to track it
  would always be stale.
  - **So the board cannot answer "has this been applied?" — only the data can.** Measured
    2026-09-21: `CC_0125`-`CC_0130` (SC slice 7) read `written`, which says nothing either way;
    querying production for SC's 240 offices is what established they had actually run.
  - ⚠ **Do not report a `written` slot as drift or as an un-applied migration.** It is the correct
    resting state of every used slot — 1,958 of them at the time of writing. This note exists
    because that reading was made once and it looked like a real finding.
- Reserving a number you never use is harmless — set its `state` to `abandoned`. The number is a
  filename label for humans, not a dense sequence, so holes cost nothing.
- **`npm run check:migrations --prefix backend` is still the auditor**, still CI-enforced, and is
  deliberately kept: it scans every local and remote ref, catches anyone who bypassed the
  allocator, and needs no database — so it still works when the steward does not.
  - 🔴 **`git fetch origin` before trusting it.** A stale worktree is the single most common
    source of a collision: one has read 1424 when upstream was at 1464, and 1825 when it was at
    1848. It compares against **every remote-tracking ref**, not just the base branch, so a
    number claimed on a colleague's pushed-but-unmerged branch fails too — but only if you have
    fetched it. `--list-duplicates` also reports slots claimed by different filenames on
    different refs.
- **There is no `schema_migrations` table and no number-ordered runner.** Each migration is applied
  **once, ad hoc**; the number is a filename label for humans. Migrations are never replayed by a
  deploy — so a column drop cannot break historical migrations, but nothing re-applies them either.
- Write them **idempotent** anyway (`IF NOT EXISTS`, `NOT EXISTS` guards, guarded `UPDATE`s) and end
  with a `DO $$ ... $$` **post-verify gate** that `RAISE EXCEPTION`s on a wrong count. This is the
  house style; match it.
- **Dry-run against prod first** by wrapping the body `BEGIN; ... ROLLBACK;` — and confirm the
  rollback actually reverted before trusting it.
- 🔴 **A MIGRATION THAT OVERWRITES A VALUE MUST RECORD THE VALUE IT OVERWROTE, IN ITS OWN HEADER.**
  There is no history table for most columns, and no `schema_migrations` to replay from, so an
  `UPDATE` is final: the previous value exists nowhere the moment it commits.
  - ⚠ **This cost a full production clone on 2026-10-27.** `CA_0335` replaced four
    `users.display_name` values with generated pseudonyms, recording only the new ones. Undoing it
    needed a Supabase "restore to a new project" of the whole database to read back four strings
    — and the clone inherits `pg_cron` and `pg_net`, so it began firing this repo's scheduled jobs
    at **production** the moment it came up (`cron.unschedule` every job before any read).
  - 🔴 **It also destroyed the evidence for its own premise.** `CA_0335` said all four rows showed
    a real name. They did not — two were invented handles. Nobody could check, because the values
    were gone. **Write the old value down and the claim stays testable.**
- 🟢 **WHERE DATABASE CHANGES RUN (2026-12-12): CODE IN THE CLOUD, DATA ON CHRIS'S MAC.** A cloud session cannot
  open a Postgres connection. The automatic GitHub pipeline (`.github/workflows/db-migration.yml`, #2230/#2236) is
  **switched off** (`gh workflow disable`): its review step needs Anthropic API credits we do not have. Its code
  stays for later; do not re-enable it without Chris. 🔴 **Chris's rule: only a write that touches member data needs
  his yes; every other write goes ahead once its checks pass.** Member data = the schemas and tables in
  `backend/scripts/lib/member-data.mjs`.
  - **Cloud session:** research and write the migration, its read-back query and its header sources; test its gates
    on a scratch Postgres. Take no slot: name it `CA_PENDING_<name>.sql` outside `migrations/` (for example next to
    the body's `SCOUT.md`). Read production through the `db lookup` workflow (label `db:lookup`,
    `backend/lookups/README.md`). Open the PR, say it needs a Mac apply, and stop.
  - **Mac session:** take the slot (`npm run steward -- slot CA --purpose "..."`), rename the file into
    `migrations/`, commit and push, then from `backend/`: `npm run db:apply-public -- migrations/<file>.sql`. It
    refuses member data twice (the text, then the tables the dry run actually touched), dry-runs (rolled back) and
    applies only if every step passed. Exit 0 applied, 3 refused for member data, 4 the dry run or apply failed.
    Do not ask Chris for public data; report what was applied. A Claude settings rule allows this command without a
    prompt, so 🔴 never add a flag to it that skips the member-data checks.
  - **Member data:** exit 3. Ask Chris; after his yes run `dry-run-migration.mjs` and `apply-migration-file.mjs` by
    hand.
  - 🔴 **Never write through the Supabase connector** (`execute_sql`, `apply_migration`): it skips every check.
  - ⚠ Not built yet: R5 (database size limit), R6 (jurisdiction-claim check), the bill-history loads (Phase 2).
- 🔴🔴 **THE DRY-RUN AND APPLY TOOLS ALREADY EXIST — `ls backend/scripts/` BEFORE WRITING ONE.**
  `dry-run-migration.mjs` and `apply-migration-file.mjs`. They have been replaced with worse
  hand-rolled copies more than once.
  - 🔴🔴 **`dry-run-migration.mjs` ONCE COMMITTED TO PROD WHILE PRINTING "ROLLED BACK".** It strips
    only the **FIRST** `BEGIN`/`COMMIT` pair, so a file holding two migrations has its second one
    run and committed for real. **ONE MIGRATION PER FILE — NEVER CONCATENATE.** Guarded in #1235;
    the guard does not make the rule optional.
- 🔴 **"APPLIED TO PROD" IS NOT "ON MASTER".** There is no `schema_migrations` table, so **the file
  is the only record that a migration exists**. Data alone cannot tell you whether the file was
  ever merged — a migration can be live in production and absent from the repo. **Check the PR,
  not just the data.**
- 🔴 **`ev_api` CANNOT REACH EVERY SCHEMA — `apply-migration-file.mjs` FAILS ON `civic_spaces`**
  with `permission denied for schema civic_spaces`. That is not a broken credential; it is the
  role. Apply such a migration through the Supabase MCP, which connects privileged.
- Numbers collide constantly because branches are long-lived. When renumbering, three things drift:
  filenames, cross-references in comments, **and migration numbers embedded in data already written
  to prod** (`source` columns, `COMMENT`s).
- 🔴 **Per-author namespaces are IN USE. Chris Cantrell's migrations are `CC_NNNN_snake_case.sql`.**
  Two authors both taking the next free number *before either pushes* is not observable from any
  repo state — fetching does not help; this is the 1681 collision. So the shared sequence is now
  one namespace among several: `CA_1` and `1` are different slots, and each author counts only
  within their own.
  - 🔴 **NEVER RESOLVE A NAMESPACE BY THE FIRST NAME "CHRIS" — TWO PEOPLE HERE ARE CALLED CHRIS.**
    Chris **Cantrell** (`Kades`, chris@empowered.vote) and Chris **Andrews** (`chrisandrewsedu`).
    This line used to read "Chris → `CA_`" and was unresolvable; the initials read as Andrews while
    the usage was mostly Cantrell's.
  - **Chris Cantrell → `CC_`**. Allocated, not counted: `steward slot CC`.
  - **Chris Andrews → `CA_`**, counting from `CA_0020` upward. Decision 2026-08-27, superseding the
    "closed to new work" line that stood here before — see below for what that line got wrong.
  - ⚠ **`CA_`'s EXISTING SLOTS ARE HISTORICALLY MIXED. Its FUTURE slots are Andrews'.** Measured
    2026-08-26: Andrews wrote `CA_0001-0003`, `CA_0011`, `CA_0012`, `CA_0015`, `CA_0016`; Cantrell
    wrote `CA_0004-CA_0010` (the NC wave) and `CA_0017-CA_0019` (compass seasons). Nothing is
    retro-renamed — `CA_0012` is embedded in 44 `compass_topic_revisions` rows and one column
    comment, so its number is load bearing. **Read an existing `CA_` slot as "whoever the git
    history says"; do not infer an author.** From `CA_0020` on, `CA_` means Andrews.
  - 🔴 **DECIDE THE AUTHOR BEFORE THE NUMBER** — it is the namespace argument you pass the
    allocator (`slot CC` vs `slot CA`), so getting it wrong still puts your migration in
    someone else's sequence. The mixture above happened because Cantrell's
    sessions reached for `CA_` while Andrews' did too. The namespace is chosen by *who is doing the
    work*, not by what the last migration in the directory happened to be called. If you cannot
    establish which Chris you are working for, ask — do not read `ls` and copy the prefix.
  - **The plain `NNNN_` sequence stays open** to everyone else — but it is **allocated now, not
    counted**: `npm run steward --prefix backend -- slot shared --purpose "..."`. This
    superseded "keep taking the next free number there exactly as before" on 2026-09-04, when CI
    began failing unreserved slots. That sequence is where the 1681 collision happened and it is
    still live (1852 was taken 2026-08-31), so it gets the same allocator as `CC_` and `CA_`.
  - Zero-pad `CA_` to four digits so `ls` sorts correctly. Leading zeros are stripped when
    comparing, so `CA_0001` and `CA_1` are the *same* slot — the checker prints the stripped form
    (`CA_1`) in collision messages, the same way it prints `47` for `047`.
  - **Always cite the full slot, namespace included** (`CA_0001`, never "migration 1"). Numbers get
    embedded in prod data and comments, and `CA_0001` vs a legacy `0001` is only unambiguous if the
    namespace travels with it.
  - Duplicates inside a namespace are still caught, by both checks.
  - Do **not** retro-rename anything into `CC_` (or out of `CA_`). Renaming an applied migration desyncs the filename
    from its apply order and from numbers already written to prod. The namespace starts now and
    applies going forward only.
  - Namespaced files sort after every numeric one. Harmless: nothing globs the directory
    (`applyMigrations.ts` carries a hardcoded 026–038 list) and migrations are applied one at a time
    by hand, so apply order is unaffected.
- 🔴 **Deleting from `inform.politician_answers` obliges you to decide what happens to the matching
  `inform.politician_context` row, in the same migration.** Removing the answer removes the chair; the
  reasoning that argued for that chair survives, still asserting a position, attached to nothing. It
  is not published while the pair has no answer — but write an answer for that pair later and
  `Citations.jsx` renders the old prose verbatim under "Why this position?".
  Paste the guard from `backend/migrations/_templates/answer_delete_context_guard.sql` and state a
  `-- @context-decision:` line; `npm run check:answer-delete-guards --prefix backend` enforces it
  (CI job "answer-delete context guards"). Seven passes skipped this on 2026-08-12/13 and took `ORPHAN_CONTEXT`
  from 50 to 224.
  ⚠ **A guard asserting the context SURVIVED is not this guard** — 1735 had one and passed green while
  creating 117 violations. The test is whether the surviving context is still a *gate-visible orphan*.
  ⚠ Two dispositions, and they are opposites: if the ladder asks about a role the person neither holds
  nor seeks, **delete** the context (a blank would assert an untested absence); if the topic genuinely
  applies and the record was read, **rewrite it as a documented blank**. Never make rows fall out by
  widening the carve-out regex in `check-stance-sources.mjs`.
- 🔴 **WRITING A `term_start` RESTATES WHO HELD THAT SEAT ON EVERY ELECTION DAY THE TERM NO LONGER
  COVERS — AND `race_candidates.is_incumbent` IS CACHED AND DOES NOT FOLLOW.** `check:incumbency`
  catches the contradiction, but it runs on **master push and the schedule only, never on a PR**, so
  it fails on the NEXT merge under somebody else's name. That is the master-only-gate rule under
  **Verification rules** (root `CLAUDE.md`), and `CC_0394` paid for it: 290 dates, 6 red rows, a 7th from `CC_0395`, and
  `CC_0396` to settle them three migrations later. Paste the delta gate from
  `backend/migrations/_templates/office_terms_incumbency_guard.sql` into any migration that writes
  `essentials.office_terms` — it fires only on a row **this transaction** moves from agreeing to
  contradicting, so other people's drift cannot fail your merge. State a
  `-- @incumbency-decision: <gated|no-effect> — why` line; `npm run check:office-terms-guards --prefix
  backend` enforces it (CI job "static guards", **which does run on PRs**). 253 applied migrations are
  grandfathered by number — but a file **added on your branch binds whatever its number is**, because
  a slot is reserved long before its file exists and `CC_0340` is sitting reserved, unwritten and
  below every floor for exactly this kind of work.
  ⚠ **Do not answer it with `reconcile-incumbency.mjs --apply`** — it reads only the predicate, and
  on those seven rows it would have published three sitting officeholders as challengers for their
  own seats. ⚠ **The two causes look identical from the row**: a *newcomer* means the date is right
  and the race row is stale; *re-elected* means the race row is right and you have written their
  latest term's start as the start of their whole tenure. `CC_0396`'s header works the split.
- 🔴 **NEVER CREATE A TABLE OR VIEW IN `public`.** Put it in the EV schema it belongs to (`inform`,
  `treasury`, `connect`, `civic`, `civic_spaces`, `empower`, `validation_quests`, `essentials`).
  From 2026-10-30 Supabase gives new `public` tables **no automatic Data API grants**
  ([discussion #45329](https://github.com/orgs/supabase/discussions/45329)).
  - **The migration that creates a table or view also, in the same file:** grants explicit
    privileges — only to the roles that need them (`anon`, `authenticated`, `service_role`, `ev_api`),
    only for the actions they need; runs `enable row level security`; and creates its policies.
    A `serial`/`bigserial` column also needs `grant usage` on its sequence; an identity column does
    not. A view needs its own grants
    and `security_invoker = on`.
  - ⚠ **PostgREST `42501 permission denied` means a grant is missing.** It is not a reason to loosen
    RLS.
  - 🔴 **Never fix a 42501 with a bulk `grant ... on all tables in schema ...`.** That also exposes
    every table in the schema whose RLS is off. Grant the one object, to the one role.

## Merging two records of one person

Written after CA_0872 to CA_0875 (2027-01-01 and 2027-01-02). `CA_0875` is the model with answers, `CA_0873` the one without.

1. **Read everything both records hold before you choose.** Scan every column that can hold a politician id, not a list from memory: votes and
   cosponsors have no foreign key to `politicians`, so a delete succeeds and leaves them orphaned.
2. 🔴 **The record with answers in a closed season stays**, also when it is the one that is switched off. A merge never edits a closed season and
   never sets `allow_closed_season_write`. The first plan for CA_0875 had this the wrong way round, and only the scan showed it.
3. **Prove that it is one person**, from a page or filing that ties both offices together. An equal name is not proof.
4. 🔴 **Check where each name and committee link came from before you keep it.** A discovery sweep had made a record from the campaign committee of
   another politician with the same surname. CA_0874 kept that person's first name as an alternate name; CA_0875 had to take it out.
   A wrong committee link becomes `research_status = 'disputed'` with a note, and is not moved as if it were right.
5. **Order, because the foreign keys are not deferrable.** `politician_context_evidence` hangs on `politician_context`, and `own_words_passages` on
   `topic_research_outcomes`, both with ON DELETE CASCADE. Copy the parent rows to the surviving id, repoint the children, then delete the old
   parents. Deleting first silently deletes the evidence.
6. **Assert in the migration:** the exact row count of every table before; zero rows of the retired id after; and the same md5 of answers,
   contexts and outcomes before and after, so the content is shown to be unchanged.
7. **In the same PR:** move `backend/data/source-store/findings/<retired id>.json` and replace the id in `instruments/`; remove the pair from
   `duplicate-people-baseline.json` **by hand** (`--update-baseline` rewrites the file and dropped 15 notes of other sessions); swap the id in
   `stance-source-baseline.json`. Leave old migrations and proposals as they are.
8. **After applying:** run `check:stance-sources` and `stage5/closing-check-all.ts`, read the person back from the API, and see that the old id gives 404.
   Then take the "second record" lines out of the topics' `no-result-reasons.tsv`.

When the merge cannot be ready before a term starts, switch on the record with the seat first (`CA_0874`) and note the pair in the baseline.
