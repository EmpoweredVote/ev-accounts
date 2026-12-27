# season-topic-prep — Settings, research folder, commands

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it at the first stage of each session.
> Links are relative to the skill folder, so they start with `../`.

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
  `s3-census-education-school-police-supplement2`). Exactly one matches the topic key: continue it, in its own
  folder names, and name it in `s3-prep-<topic_key>/TRAIL.md`. Several match: file a `fault` item that blocks the
  topic (`waiting.py add --kind fault --blocks topic`), listing each with its stage outputs. **Never start a second
  trail for a topic.** Create `s3-prep-<topic_key>/` only when none exists.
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
| Store merge (staging copy into the repo store) | `npm run source-store --prefix backend -- merge --from <abs dir> [--people <abs ids file>]` |
| Topic list hash for a single-subject verdict | `npm run source-store --prefix backend -- topic-list-hash --season open\|draft\|<uuid>` |
| Read-only query (one SQL file, inside `BEGIN READ ONLY … ROLLBACK`) | `npm run db:ro --prefix backend -- --file <abs .sql> [--json]` |
| Identity check (roll-call names to roster people) | `npm run census:identity --prefix backend -- --rollcalls <abs json> --sessions <abs json> --roster <abs tsv> --out <abs json>` |
| Census votes from the datasets on disk (run from `backend/`) | `python3 -I scripts/census-votes.py sessions --ds <root> --state XX` · `find --ds <root> --state XX --year YYYY --bill <n>` · `link --ds <root> --picks <abs tsv> --idmap <tsv> [--idmap …] --out <abs json>` · `xcheck --linked <abs json> --official <abs json> … --roster <abs tsv> --out <abs json> [--tamper]` |
| Member ids held in the database, for a roster (run from `backend/`) | `npx tsx scripts/member-ids/export-member-ids.ts --roster <abs tsv with politician_id> --out <abs tsv>` |
| Local inventory: shape check (G1 with `--strict`) | `npm run local:validate --prefix backend -- --topics <abs json> [--strict --roster <abs roster.json> --store <abs city>/store-staging] <abs file>...` |
| Local inventory: known votes (G3) | `npm run local:known --prefix backend -- --known <abs known-votes.json> --roster <abs roster.json> --store <abs city>/store-staging <abs file>...` |
| Local inventory: planted faults (G4) | `npm run local:plant --prefix backend -- --file <abs> --roster <abs> --known <abs> --topics <abs> --store <abs city>/store-staging [--with <abs deep.json>]` |
| Local inventory: preregistration (before any draw) | `npm run local:sample --prefix backend -- prereg --city place:<geoid> --seed <fresh random string> --codebook <abs docs/codebook/local-inventory-tagging.md> --out <abs city dir>` |
| Local inventory: seeded draws (G5b, G7, pass 1 of G8) | `npm run local:sample --prefix backend -- draw --prereg <abs> --prereg-sha <abs> --full <abs> [--deep <abs>] --out <abs dir>` |
| Local inventory: pass-2 worklist (after `hidden.json`) | `npm run local:sample --prefix backend -- worklist2 --draw <abs> --full <abs> [--deep <abs>] --hidden <abs hidden.json> --out <abs dir>` |
| Local inventory: second-reader figures (G8) | `npm run local:agreement --prefix backend -- --first <abs> [--first <abs>] --draw <abs> --pass1 <abs> --pass2 <abs> --hidden <abs hidden.json> [--disagreements <abs md>] [--resolved <abs>] [--hidden-rulings <abs>] --out <abs md>` |
| Local inventory: trust file, write / check | `npm run local:trust --prefix backend -- write --city <abs dir> --topics <abs> --codebook <abs docs/codebook/local-inventory-tagging.md> --transcript-pass1 <abs jsonl> --transcript-pass2 <abs jsonl> --rulings LR1,…,LR9` / `… -- --check --city <abs dir> --topics <abs> --codebook <abs>` |
| Local inventory: city × topic table | `npm run local:rollup --prefix backend -- --topics <abs json> --out <abs md> [--roster <abs roster.json>]... [--confirmations <abs>]... <abs file>...` |
| Local census (trusted cities only) | `npm run local:census --prefix backend -- --topic <key> --city <abs dir>... --duties <abs json> --topics <abs topics.json> --codebook <abs tagging codebook> --out <abs dir>` |

The data sources a census reads (datasets, ID maps, state APIs), with what each gives and when it was last tested,
are in [stage0-census.md](stage0-census.md#data-sources-for-votes-and-names).

`--research <dir>` joins `<dir>/rows.tsv` onto the database rows. `--research-only <dir>` uses `rows.tsv` alone
(for a frozen test set). Every file path passed to `db:ro` and `census:identity` must be absolute too.

**`gates.tsv` columns** (tab-separated): `instrument_id`, `vote_date`, `body`, `motion`, `kind` (action-item,
consent, en-bloc, roll-call, sponsor), `yes`, `no`, `absent`, `body_size`, `own_motion`, `higher_law_duty`,
`multi_subject`, `gate`, `note`. `gate` is the first gate that applies, by the rules in
`backend/scripts/lib/gatePrescreen.ts`; empty means the record can seat.
