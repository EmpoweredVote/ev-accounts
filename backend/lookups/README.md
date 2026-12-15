# backend/lookups — read-only production lookups, run by GitHub Actions

A cloud session cannot connect to the database. When it needs to know what production holds, it writes the query
here and the `db lookup` workflow (`.github/workflows/db-lookup.yml`) runs it and posts the rows on the PR.

## How

1. Add `backend/lookups/<YYYY-MM-DD>-<topic>.sql` to your PR. Plain reads only: `SELECT`, `WITH`, `VALUES`,
   `TABLE`. Up to 10 statements per file, 5 files per run.
2. Add the label `db:lookup` to the PR (`gh api repos/EmpoweredVote/ev-accounts/issues/<n>/labels -f "labels[]=db:lookup"`),
   or run the workflow by hand from the Actions tab with the PR number.
3. Read the comment. The label is removed when the run ends; add it again after changing a file.

Only files the PR **adds or changes** here are run. Old lookups stay as a record of what was asked.

## Limits

- Runs as `ev_ci_read` (migration `CA_0735`): it reads only the relations granted to it. A table it is not granted
  fails with `42501`; a new grant is a new migration.
- 🔴 **No member data.** A file that names `app_auth`, `auth`, `vault`, `public.users` or the compass response and
  lens tables is refused before anything connects (list: `backend/scripts/lib/member-data.mjs`). This repo is
  public, and so is every comment the workflow posts.
- READ ONLY transaction, 30 s `statement_timeout`, 200 rows per statement (the comment says when a result was cut).
- A statement whose plan reads a whole big table (`essentials.legislative_votes`, `transparent_motivations.contributions`,
  the `treasury` tables) is refused. Filter on a column an index leads with (root `CLAUDE.md`, "Never aggregate the
  big tables in production").
- No approval is needed: the login cannot write.
