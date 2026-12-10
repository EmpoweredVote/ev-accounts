# Production database writes through GitHub Actions, behind an approval — design

Status: draft for Chris Andrews's review, 2026-12-10. Nothing here is built.

## Why

Claude cloud sessions (Claude Code on the web) can build, test and open PRs for this repo, but they cannot reach
the database. Measured 2026-12-10 from a cloud session: DNS for `aws-0-us-west-1.pooler.supabase.com` resolves
once the host is allowed, but every TCP connection to 5432 and 6543 is refused in about 7 ms, by the sandbox's
own network (it passes HTTPS through a proxy and nothing else). No environment setting changes that.

So today every step that touches production — a migration's dry run and apply, a bill-history `--apply` — has to
run on Chris's Mac. That keeps Chris as the bottleneck for work that is otherwise finished in the cloud.

This design moves those steps to GitHub Actions, which can reach the database, and puts Chris's yes in front of
every write as a GitHub-enforced approval rather than a rule an agent is asked to follow.

## Goals and non-goals

Goals:

- A PR that carries a migration (phase 1) or a bill-history load (phase 2) can be rehearsed and applied without
  Chris's Mac.
- Every write waits for an approval click from a named reviewer. The click happens after the reviewer has seen
  the rehearsal output for exactly what will run.
- The write password is never available to a Claude session, a PR branch, or a fork.
- What is applied equals what was rehearsed and reviewed, checked by the job, not by eye.

Non-goals:

- Applying migrations automatically on merge. Migrations here are applied ad hoc (CLAUDE.md); this keeps that.
- Replacing the local tools. `dry-run-migration.mjs`, `apply-migration-file.mjs` and the bill-history scripts
  stay the only code that touches the database; the workflow only runs them.
- Letting cloud sessions read the database interactively. They cannot, and this does not change it.

## Two facts that shape the design

1. **This repo is public.** Anyone can read its workflow logs, and anyone signed in to GitHub can download its
   workflow artifacts. A job here must never print or upload anything that is not already public. Bill-history
   rows are public records. Member accounts, emails and addresses are not, and a migration that touches them
   must not have its rows printed or its rollback file uploaded (rule R4 below).
2. **`DATABASE_URL` is already a repository-level secret (set 2026-07-30), and `ci.yml` uses it in about 30
   steps.** A repository secret is readable by any workflow that runs from any branch in this repo. A branch can
   change the workflow file itself, so anyone or anything that can push a branch can get the production password
   without review. That includes the Claude GitHub App that cloud sessions push with. This is true today,
   independent of this design, and phase 0 closes it.

## Design

### Phase 0 — close the existing exposure (do first)

- Find out which database role the current `DATABASE_URL` secret logs in as. If it is `postgres` or another
  role that can write, it is the exposure in fact 2.
- Create a read-only login (`ev_ci_read`, name to confirm) that can SELECT the tables CI's live checks read, and
  nothing in `app_auth` or any other schema holding member data. Verify by listing the CI steps that use
  `DATABASE_URL` and running each against the new login on a branch before switching.
- Replace the repository secret's value with the read-only login. CI keeps working; a leaked value can no longer
  write.
- The role is created in a migration **without a password** (migrations are public and committed). The password
  is set from Chris's Mac with `ALTER ROLE ... PASSWORD` and pasted straight into the GitHub secret. It is never
  written to a file.

### GitHub environments

A GitHub *environment* holds secrets that a job can read only after the environment's protection rules pass.
Free for public repositories.

| Environment | Secret | Protection | Used by |
|---|---|---|---|
| `db-rehearse` | `DATABASE_URL_WRITE` | Required reviewer: Chris Andrews (optional second: Chris Cantrell) | rehearsal job |
| `db-write` | `DATABASE_URL_WRITE` | Required reviewer as above; deployment branch: `master` only | apply job |

- Both hold a login that can write, because a migration dry run executes the migration and then rolls back: it
  needs write rights to rehearse at all. The approval on `db-rehearse` is what makes that safe. The reviewer
  approves after reading the PR's diff, including any change to `.github/workflows/`.
- "Prevent self-review" stays **off**. Cloud sessions push and open PRs as Chris's GitHub account, so Chris is
  usually the PR author and must still be able to approve.
- `db-write` accepts only runs from `master`, so the applied file is the merged, reviewed file.

### Phase 1 — migrations

New workflow `.github/workflows/db-migration.yml`.

**Rehearse** — trigger: a PR label `db:rehearse` (so a rehearsal never starts by itself), or `workflow_dispatch`
naming a PR.

1. Find the migration files the PR adds under `backend/migrations/`. Exactly one per run (R1). More than one: fail
   and say so.
2. Wait for approval on `db-rehearse`.
3. `npm ci` in `backend/`, then `node scripts/dry-run-migration.mjs <file>` (plus `--verify <file>` when the PR
   carries one next to the migration, named `<migration>.verify.sql`).
4. Post the output to the PR as a comment, plus the migration file's sha256. If the migration touches a schema
   that holds member data (R4), post only the counts and the pass/fail lines.

**Apply** — trigger: `workflow_dispatch` on `master` with the migration's path and the sha256 the rehearsal
comment posted.

1. Refuse unless the file on `master` has that sha256 (R2): what is applied is what was rehearsed.
2. Wait for approval on `db-write`. The approval screen shows the inputs; the reviewer checks them against the
   rehearsal comment.
3. Run the dry run again. Refuse if it fails.
4. `node scripts/apply-migration-file.mjs <file>`.
5. Post the result to the PR. On failure, nothing is committed (the applier owns one transaction).

### Phase 2 — bill-history loads

Same two jobs, running `scripts/bill-history/openstates-import.ts` (and later the other importers) instead of
the migration tools. Two extra problems:

- **Input files.** The importer reads one state's extract of the monthly Open States dump. Extracts are made on
  Chris's Mac from the 10.8 GB dump and are up to 1.7 GB per state (CA). They are not in git.
  Recommended: upload each state's extract, compressed, as an asset on a GitHub Release in this repo
  (`openstates-extracts-2026-11`, one asset per state; the limit is 2 GiB per asset). The job downloads it with the
  built-in token. Open States data is public, so a public release is acceptable. Alternative: a Supabase Storage
  bucket, which needs splitting (50 MB per object) and a storage key in the environment.
- **Plan equality.** The rehearsal runs `--dry-run --json plan.json`; the apply job runs the dry run again,
  refuses unless its JSON equals the rehearsed plan (R2), then runs `--apply`. This is the rule the bill-history
  runs already follow by hand ("each fresh dry run = the reviewed plan, else stop").

Later, a narrower login for loads only (INSERT and UPDATE on the bill-history tables, no DELETE, no DDL) can
replace `DATABASE_URL_WRITE` for phase 2 jobs.

### Rules every job follows

- **R1. One change per run.** One migration file, or one state's sessions. Small blast radius, readable approval.
- **R2. Apply equals rehearsal.** Checked by sha256 (migrations) or plan JSON (loads), inside the job.
- **R3. One write at a time.** A single `concurrency` group across both workflows, `cancel-in-progress: false`.
- **R4. Nothing private in logs or artifacts.** A migration whose text names `app_auth.` or another member-data
  schema prints counts and pass/fail lines only and uploads no rollback file. Rollback files of public data are
  kept as workflow artifacts (90 days) and also committed under `backend/data/rollbacks/` by the PR that follows.
- **R5. The database's limits still apply.** The CLAUDE.md rules on big tables and Disk IO hold for these jobs.
  Each apply posts the database size after it runs, and the apply job refuses when the size is over the
  ADR 0010 limit (45 GB) unless the run's input sets an explicit override.
- **R6. Jurisdiction claims.** The rehearsal job runs `steward who` and fails if another session holds a claim
  on the state or place the change touches.
- **R7. Timeouts.** Every job has `timeout-minutes`, and the write login carries a `statement_timeout`.

## What the flow looks like for Chris

1. A cloud session finishes the code and opens a PR, with a migration or a load plan.
2. Chris (or the session) adds the `db:rehearse` label. GitHub asks Chris to approve the rehearsal. Chris reads the
   diff and approves.
3. The rehearsal output appears as a PR comment.
4. Chris merges, then starts the apply from the Actions tab (or a session starts it for him) and approves on
   `db-write` after checking the sha256 against the comment. This works from a phone.
5. The result appears on the PR.

## Open questions for Chris

1. Who besides Chris Andrews may approve: Chris Cantrell?
2. Phase 2 input files: GitHub Release assets (recommended) or Supabase Storage?
3. Phase 0 changes CI's database login. Is a short window of red CI acceptable while the live checks are moved to
   the read-only login, or should both secrets run side by side first?
4. Should starting the apply be manual (`workflow_dispatch`, as designed), or start by itself on merge and wait for
   the `db-write` approval?

## Build order

1. Phase 0 (read-only CI login, swap the secret). Small, closes a real exposure, needed before cloud sessions
   push more branches.
2. Phase 1 for migrations, proved on one harmless migration (a comment-only or a no-op `DO` block with a
   post-verify that is watched failing first).
3. Phase 2, starting with one small state already loaded, run as a `--subjects-only` re-run whose plan should
   change nothing.
