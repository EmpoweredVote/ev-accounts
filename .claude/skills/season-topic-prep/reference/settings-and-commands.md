# season-topic-prep — Settings, research folder, commands

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it at the first stage of each session.
> Moved here word for word from the old single-file SKILL.md (2026-12-03); rules unchanged. Links are relative to the skill folder, so they start with `../`.

## Settings

- **Settings file:** [config.json](../config.json) (committed). It holds the Monday board, group, column ids, status
  labels, the research root and the source-store path. Nothing in this skill reads another person's files.
- **Overrides by environment variable:** `EV_MONDAY_USER_ID` (your Monday user id, used as the Story owner) and
  `EV_RESEARCH_ROOT` (your research root). Without them, the owner is the Monday user the connector is signed in as,
  and the research root is `~/Documents/GitHub/.planning/research`. The Story owner is the runner, the person
  running this skill (Chris Andrews by default).
- **Research folder:** `<research root>/s3-prep-<topic_key>/`, with one subfolder per stage (`stage0a/`, `stage0/`,
  `stage1/`, `stage2/`, `stage3/`, `stage4/`, `stage5/`). It is local and never pushed.
  🔴 **Before creating any folder, look for an existing trail.** Search the research root for `s3-pilot-*`,
  `s3-census-*` and `s3-prep-*` folders whose name contains the topic key or its short name (for example
  `s3-pilot-homelessness-stage0a` … `-stage3`, `s3-pilot-school-police-stage4`, `s3-pilot-equity-programs/stage1/`,
  `s3-census-education-school-police-supplement2`). If any exist, show them to the runner with the stage outputs
  you found in each (mapped to this skill's file names), and 🛑 ask which trail to continue. Continue there, in its
  own folder names. **Never start a second trail for a topic.** Create `s3-prep-<topic_key>/` only when none exists.
- **Source store:** `backend/data/source-store/` in the repo, committed with each stage's PR. See
  [SOURCE-STORE.md](../SOURCE-STORE.md).
- **Repo changes** (store files, migrations, annexes, codebook lines, RULINGS.md lines) go through your own
  ev-accounts worktree, a branch and a PR. Commit with an explicit pathspec only.
- **Database:** your own `backend/.env`. In a worktree the CLIs below borrow the main checkout's `.env`.
- **Migration slots:** `npm run steward --prefix backend -- slot <CA|CC> --purpose "…"`, in **your own** namespace
  (`CA_` = Chris Andrews, `CC_` = Chris Cantrell). Never infer it from a first name; ask if you do not know who you
  are working for.
- **Running the CLIs:** from the repo root, as `npm run <name> --prefix backend -- …`. npm switches into
  `backend/`, so 🔴 **every file path you pass (`--research`, `--research-only`, `--rows-out`, `--out`, `--transcript`,
  `--cwd`, `--forbid`) must be absolute.**

| What | Command |
|---|---|
| Seat rate (read-only) | `npm run topic:seat-rate --prefix backend -- --topic <key> [--season open\|draft\|<uuid>] [--research <abs dir>] [--research-only <abs dir>] [--rows-out <abs file>] [--json]` |
| Rung lint (read-only) | `npm run topic:ladder-lint --prefix backend -- --topic <key> [--season open\|draft\|<uuid>]` |
| Blindness check | `npm run topic:blindness-check --prefix backend -- --transcript <abs jsonl> --forbid <abs path> [--forbid …] --out <abs file> [--cwd <abs dir>]` |
| Store check | `npm run source-store --prefix backend -- validate [--root <abs dir>]` |
| Store merge (staging copy into the repo store) | `npm run source-store --prefix backend -- merge --from <abs dir>` |
| Topic list hash for a single-subject verdict | `npm run source-store --prefix backend -- topic-list-hash --season open\|draft\|<uuid>` |
| Read-only query (one SQL file, inside `BEGIN READ ONLY … ROLLBACK`) | `npm run db:ro --prefix backend -- --file <abs .sql> [--json]` |
| Identity check (roll-call names to roster people) | `npm run census:identity --prefix backend -- --rollcalls <abs json> --sessions <abs json> --roster <abs tsv> --out <abs json>` |
| Census votes from the datasets on disk (run from `backend/`) | `python3 -I scripts/census-votes.py sessions --ds <root> --state XX` · `find --ds <root> --state XX --year YYYY --bill <n>` · `link --ds <root> --picks <abs tsv> --idmap <tsv> [--idmap …] --out <abs json>` · `xcheck --linked <abs json> --official <abs json> … --roster <abs tsv> --out <abs json> [--tamper]` |
| Member ids held in the database, for a roster (run from `backend/`) | `npx tsx scripts/member-ids/export-member-ids.ts --roster <abs tsv with politician_id> --out <abs tsv>` |

The data sources a census reads (datasets, ID maps, state APIs), with what each gives and when it was last tested,
are in [stage0-census.md](stage0-census.md#data-sources-for-votes-and-names).

`--research <dir>` joins `<dir>/rows.tsv` onto the database rows. `--research-only <dir>` uses `rows.tsv` alone
(for a frozen test set). Every file path passed to `db:ro` and `census:identity` must be absolute too.

**`gates.tsv` columns** (tab-separated): `instrument_id`, `vote_date`, `body`, `motion`, `kind` (action-item,
consent, en-bloc, roll-call, sponsor), `yes`, `no`, `absent`, `body_size`, `own_motion`, `higher_law_duty`,
`multi_subject`, `gate`, `note`. `gate` is the first gate that applies, by the rules in
`backend/scripts/lib/gatePrescreen.ts`; empty means the record can seat.
