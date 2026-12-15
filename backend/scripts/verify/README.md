# Read-back queries for migrations rehearsed by the `db migration` workflow

A file here named `<migration file name without .sql>.verify.sql` (for `backend/migrations/CA_0812_fix_terms.sql`:
`CA_0812_fix_terms.verify.sql`) is passed to `dry-run-migration.mjs --verify` when the PR that carries it is
rehearsed. It runs inside the rolled-back transaction, after the migration, so it shows the end state before it is
thrown away. Its rows are posted on the PR, which is public: never read member data here.

They live here, not next to the migration, because the slot checks read every `NNNN_`-prefixed file under
`backend/migrations/` as a migration.
