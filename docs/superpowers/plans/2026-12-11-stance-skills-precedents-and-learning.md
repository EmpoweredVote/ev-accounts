# Stance-research skills that learn (project 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rulings become one file each, with a lookup, generated pages and role sheets, a proposal flow, a lessons
step, a scorecard and a one-person list, so the stance-research skills ask Chris fewer questions over time.

**Architecture:** A TypeScript `rulings` CLI (`backend/scripts/rulings/`) owns the store (two roots: repo and
local), the checks, the lookup, proposals and every generated page. It writes `<stage5>/coder-rulings.md` in
today's section format, so the five readers of that file (`stage5_prompts.py`, `run_state.py`, `session_card.py`,
`coder-inputs.ts`, `record-script.ts`) do not change. Python Stage 5 tools gain a scorecard and a one-person list.

**Tech Stack:** TypeScript run with `tsx`, `vitest` (CI runs it via `npm run test:unit`), `js-yaml` (already a
dependency) for front matter; Python 3 standard library for Stage 5 tools, tested in `check_tools.py` (`@check`
functions; pytest is not installed).

**Spec:** `docs/superpowers/specs/2026-12-11-stance-skills-precedents-and-learning-design.md`

## Global Constraints

- Only Chris Andrews or Chris Cantrell make rulings; `ruled.by` and `answer.by` accept exactly `Chris Andrews` or `Chris Cantrell`. Existing "runner" entries are recorded as `Chris Andrews`.
- A ruling with `names_people: true` lives only in the local root `~/Documents/GitHub/.planning/research/rulings-local/` (override `--local-root`); never in the repo. Generated output that includes local rulings is written under `.planning/` only.
- A proposal never seats, blanks, or enters a sheet until its status is `active`.
- Drafter sheets never carry a ruling with `names_instruments: true`.
- No ruling, rung, ladder or codebook text changes; conversion keeps every ruling's text.
- No database reads or writes anywhere in this plan.
- `next_step.py` keeps working; no skill file moves.
- Repo rules: work only in this worktree (`_worktrees/ev-accounts/skills-learning-design`); commit with an explicit pathspec (`git commit -F msg -- <paths>`); one PR per task group listed in Task 11.
- Statuses: `active | waiting | replaced | proposed | refused`. Roles: `coder | census | drafter | validator | desk | researcher`. Kinds: `ladder | record-kind | coding | census | process | local | source`.

## Review Focus

1. **A ruling body that contains a `## ` or `### ` line** would split a section when rendered or cut. Expect `check` to refuse it, naming the file. (Task 1)
2. **The local root missing** (CI, Chris Cantrell's machine). Expect `check`, `find` and the `RULINGS.md` build to work on the repo root alone; expect `build --coder-sheet` to refuse, rather than silently drop, a topic whose sheet needs local rulings. (Tasks 1, 5)
3. **A hand edit to a generated `coder-rulings.md`.** Expect `build` to refuse to overwrite it and point at `coder-notes.md`. (Task 5)
4. **Answering a proposal twice, or by someone else.** Expect the second answer refused, and any `--by` other than the two names refused. (Task 4)
5. **An id with capitals, spaces or curly quotes.** Expect `check` to refuse any id not matching `^[a-z0-9][a-z0-9.-]*$`. (Task 1)

---

### Task 1: The store — parse, load, validate, `check`, CI

**Files:**
- Create: `backend/scripts/rulings/store.ts`, `backend/scripts/rulings/cli.ts`
- Create: `backend/scripts/rulings/store.test.ts`, `backend/scripts/rulings/fixtures/` (small repo and local roots)
- Modify: `backend/package.json` (scripts), `.github/workflows/ci.yml` (backend job, after `npm run test:unit` at line 284)

**Interfaces:**
- Produces:
  - `type Ruling = { id: string; title: string; question: string; kind: Kind; section: string; order: number; scope: { topics: 'all' | string[]; levels?: string[]; states?: string[]; stages?: string[] }; roles: Role[]; names_instruments: boolean; names_people: boolean; coder_line?: string; coder_line_hash?: string; status: Status; replaced_by?: string; takes_effect_with?: string; ruled?: { date: string; by: Ruler; source: string }; proposal?: Proposal; answer?: Answer; body: string; root: 'repo' | 'local'; path: string }`
  - `type Proposal = { quote?: string; readings: string[]; recommend: string; cost: string; searched: string; nearest: { id: string; why: string }[] }`
  - `type Answer = { decision: 'accept' | 'refuse' | 'already'; already_id?: string; words: string; by: Ruler; date: string }`
  - `parseRuling(text: string, path: string, root: 'repo' | 'local'): Ruling` — file = `---\n<yaml>\n---\n<body>`.
  - `loadStore(opts: { repoRoot: string; localRoot?: string }): { rulings: Ruling[]; localPresent: boolean }` — reads `*.md` under each root (and `proposals/`), skips `_frame.md`.
  - `validate(rulings: Ruling[]): Problem[]` where `type Problem = { path: string; message: string }`.
  - `bodyHash(body: string): string` — sha256 hex of `body.trim()`.
  - `REPO_ROOT = '.claude/skills/season-topic-prep/rulings'` (from the repo root); `defaultLocalRoot()` = `~/Documents/GitHub/.planning/research/rulings-local`.
  - npm scripts: `"rulings": "tsx scripts/rulings/cli.ts"`, `"check:rulings": "tsx scripts/rulings/cli.ts check"`.

- [ ] **Step 1: Write failing tests** in `store.test.ts`, one per rule, each on a fixture that breaks only that rule, plus one valid fixture that yields `[]`:
  `duplicate id`; `replaced_by points nowhere`; `names_people true in repo root`; `waiting without takes_effect_with`; `coder role without coder_line`; `coder_line_hash != bodyHash(body)` (message contains `coder_line stale`); `status not in enum`; `ruled.by not one of the two names`; `two active rulings with the same normalised question` (lowercase, punctuation stripped, spaces collapsed); `body contains a line starting "## " or "### "` (Review Focus 1); `id fails ^[a-z0-9][a-z0-9.-]*$` (Review Focus 5); `proposed without proposal.searched`. And: `loadStore with a missing localRoot returns localPresent false and the repo rulings` (Review Focus 2).
- [ ] **Step 2: Run** `cd backend && npx vitest run scripts/rulings/store.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement** `store.ts` with the signatures above (front matter via `js-yaml`), and `cli.ts check [--local-root <dir>]`: prints each problem as `path: message`, exits 1 on any, 0 otherwise, and prints `checked N rulings (local root: present|absent)`.
- [ ] **Step 4: Run** the tests — expect PASS. Run `npm run check:rulings` — expect `checked 0 rulings` and exit 0 (store is empty).
- [ ] **Step 5: Add the CI step** `- run: npm run check:rulings` (working directory `backend`) to the backend job after the unit tests.
- [ ] **Step 6: Commit** `backend/scripts/rulings/ backend/package.json .github/workflows/ci.yml`.

### Task 2: Convert `RULINGS.md` and render it back byte-for-byte

**Files:**
- Create: `backend/scripts/rulings/render.ts`, `backend/scripts/rulings/render.test.ts`
- Create: `backend/scripts/rulings/convert-rulings-md.ts` (one-off; kept for the record)
- Create: `.claude/skills/season-topic-prep/rulings/_frame.md` and one `<id>.md` per `### ` entry (79)
- Modify: `.claude/skills/season-topic-prep/RULINGS.md` (becomes generated)

**Interfaces:**
- Consumes: `loadStore`, `validate`, `parseRuling` (Task 1).
- Produces: `renderRulingsMd(frame: string, rulings: Ruling[]): string`; `GENERATED_BANNER = '<!-- generated by npm run rulings -- build; edit the files in rulings/, not this page -->'`; CLI `build` (writes `RULINGS.md` from the repo root only) and `check` gains: `RULINGS.md` differs from `renderRulingsMd(...)` → problem.
- Frame format: `_frame.md` is today's file with every entry removed and, where a section's entries stood, one line `<!-- entries: <section> -->`. `render` puts the banner first, then fills each marker with that section's `active`, `waiting` and `replaced` rulings in `order`, each as `### <title>\n<body>`.

- [ ] **Step 1: Write failing tests:** `render reproduces a three-entry fixture exactly`; `render orders by order, not file name`; `render omits proposed and refused rulings`.
- [ ] **Step 2: Run** `npx vitest run scripts/rulings/render.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** `renderRulingsMd` and the `build` command.
- [ ] **Step 4: Write `convert-rulings-md.ts <RULINGS.md> <out dir>`:** split on `## ` (section key = slug of the heading) and `### ` (one ruling each); `title` = heading text, `body` = text up to the next heading, verbatim; `section`, `order` from position; `ruled` parsed from the `**Date and source:**` line (a "runner" attribution → `Chris Andrews`; the LR1 entry → `Chris Cantrell`, as its text says); `status: active`; `scope.topics` = the topic key for "Topic-scoped readings" entries, else `all`; `roles` by section: coding, stage5, local, topic-scoped → `[coder]`; census → `[census]`; process → `[desk]`; rulebook → `[drafter, validator]`; `names_instruments` true when the body matches a bill pattern (`\b[A-Z]{1,3}[- ]?\d{1,5}\b`, `H\.R\.`, `S\. ?\d`) or a roll-call id; `names_people` left false for every entry (today's file is already public). `question` is drafted per entry (one plain-language line); `coder_line` is drafted for coder-role entries, with `coder_line_hash = bodyHash(body)`.
- [ ] **Step 5: Run the converter** into `.claude/skills/season-topic-prep/rulings/`, then `npm run rulings -- build`.
- [ ] **Step 6: Control.** `git diff --stat -- .claude/skills/season-topic-prep/RULINGS.md` must show only the banner line added. Then change one word in one ruling file, run `npm run check:rulings` — expect exit 1 naming `RULINGS.md`; restore the word, re-run — expect exit 0. Record both outputs in the PR.
- [ ] **Step 7: Commit** the store files, `_frame.md`, `RULINGS.md`, `render*.ts`, `convert-rulings-md.ts`, `cli.ts`.

### Task 3: Lookup — `find`

**Files:**
- Create: `backend/scripts/rulings/find.ts`, `backend/scripts/rulings/find.test.ts`

**Interfaces:**
- Consumes: `loadStore` (Task 1).
- Produces: `find(rulings: Ruling[], q: { text: string; topic?: string; stage?: string; kind?: Kind; limit?: number }): { id: string; title: string; question: string; score: number }[]`; CLI `find "<question>" [--topic k] [--stage s] [--kind k] [--limit 5]` printing `id  score  question` per line, then `searched: "<text>" topic=… stage=…` (the line a proposal copies into `searched`).
- Scoring: lowercase word tokens minus a short stop-word list; score = 3 × matches in `question` + 2 × in `title` + 1 × in `body`, divided by the query's token count. Only `active` rulings whose scope admits the topic and stage. Score > 0 only, highest first.

- [ ] **Step 1: Write failing tests:** `a reworded question finds its ruling first` (fixture question "Can a resolution that is not law seat a chair?"; query "Can a federal simple resolution seat a chair?"); `a ruling scoped to another topic is not returned`; `replaced and proposed rulings are not returned`; `a query with no shared words returns []`.
- [ ] **Step 2: Run** `npx vitest run scripts/rulings/find.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** `find` and the CLI command.
- [ ] **Step 4: Run** — expect PASS. Run `npm run rulings -- find "Can a sponsorship alone seat a chair?"` — expect the E1/co-sponsorship ruling among the top three; paste the output in the PR.
- [ ] **Step 5: Commit.**

### Task 4: Proposals — `propose`, `answer`, `activate`

**Files:**
- Create: `backend/scripts/rulings/proposals.ts`, `backend/scripts/rulings/proposals.test.ts`

**Interfaces:**
- Consumes: `loadStore`, `parseRuling`, `validate`, `find` (Tasks 1, 3).
- Produces:
  - `propose(args: { id; question; kind; topic: string | 'all'; quote?; readings: string[]; recommend; cost; searched; nearest: { id; why }[] | 'none'; namesPeople: boolean }, localRoot: string): string` — writes `<localRoot>/proposals/<id>.md` with `status: proposed`; returns the path. `nearest: 'none'` is written as `[]` and is the only way to give none.
  - `answer(id: string, a: { decision: 'accept' | 'refuse' | 'already'; alreadyId?: string; words: string; by: Ruler; section?: string; takesEffectWith?: string; date?: string }, roots): string` — accept: status `active` (or `waiting` when `takesEffectWith`), `ruled = { date, by, source: 'proposal <id>' }`, body = the question + Chris's words; if `names_people` is false it moves to the repo root with `section` (required) and `order` = last in that section + 1. refuse/already: status `refused`, `answer` set, stays local. Refuses a second answer and any `by` outside the two names (Review Focus 4). `already` requires `alreadyId` to exist and be `active`.
  - `activate(revision: string, roots): string[]` — every `waiting` ruling with `takes_effect_with === revision` becomes `active`; returns their ids.
  - CLI: `propose …`, `answer <id> --accept|--refuse|--already <id> --by "<name>" --words "<text>" [--section s] [--takes-effect-with r]`, `activate --revision <id>`, `open` (lists proposals with status `proposed`, grouped by topic, as Markdown).

- [ ] **Step 1: Write failing tests:** `propose without searched is refused`; `accept moves a no-names proposal into the repo root in its section`; `accept keeps a names_people proposal in the local root`; `answer twice is refused`; `answer by "the runner" is refused`; `already with an unknown id is refused`; `activate flips only the matching waiting rulings`; `open lists only proposed`.
- [ ] **Step 2: Run** `npx vitest run scripts/rulings/proposals.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** `proposals.ts` and the CLI commands.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Wire the skill text.** In `.claude/skills/season-topic-prep/SKILL.md` "How to ask for a ruling": before asking, run `npm run rulings -- find`; if a ruling settles it, apply it and cite the id; else `npm run rulings -- propose` and ask. Record Chris's answer with `npm run rulings -- answer` (never by editing `RULINGS.md`). Replace `RULINGS.md` "How to add a ruling" (in `_frame.md`) with these commands. In `STAGE4-RECIPE.md`, after the apply step: `npm run rulings -- activate --revision <id>`. Rebuild `RULINGS.md`.
- [ ] **Step 6: Commit.**

### Task 5: Role sheets and the generated `coder-rulings.md`

**Files:**
- Create: `backend/scripts/rulings/sheets.ts`, `backend/scripts/rulings/sheets.test.ts`
- Create (generated): `.claude/skills/season-topic-prep/sheets/{census,drafter,validator,desk,researcher}.md`
- Modify: `backend/scripts/stage5/stage5_init.py:107-109`, `backend/scripts/stage5/check_tools.py` (one new `@check`)
- Modify: `.claude/skills/season-topic-prep/SKILL.md` "Before every stage" step 1; `.claude/skills/research-stances/SKILL.md` rules list; `templates/stage5-coder-rulings-standing.md` (delete; replaced by the coder sheet)

**Interfaces:**
- Consumes: `loadStore`, `validate` (Task 1).
- Produces:
  - `roleSheet(rulings, role: Role, opts: { full: boolean }): string` — `active` rulings with that role and `scope.topics === 'all'`; full text for desktop roles; drafter excludes `names_instruments`. Written from the repo root only.
  - `coderSheet(rulings, topic: string): string` — sections in today's syntax: `## Standing rulings (generated) {all}` (topic `all` or this topic, no states, not federal-only), `## Rulings (generated) {federal}` (levels = federal only), `## Rulings for XX (generated) {state:xx}` per state; one line each: `- [<id>] <coder_line>`.
  - `writeCoderRulings(stage5Dir: string, topic: string, rulings): void` — writes `<stage5>/coder-rulings.md` = `<!-- generated … sha256:<hash of the rest> -->` + `coderSheet(...)` + `coder-notes.md` verbatim. Refuses when the existing file has no banner or its hash does not match its content (Review Focus 3), naming `coder-notes.md`. Refuses when the topic has local-only rulings and the local root is absent (Review Focus 2).
  - `annexGaps(rulings, annexDir: string): string[]` — each active topic-scoped ruling whose id or title does not appear in `docs/codebook/annex/season3/<topic>.md`, and each annex "reading" heading with no ruling. `check` prints these as `warning:` lines and does not fail on them.
  - CLI: `build` also writes the role sheets; `build --coder-sheet <stage5 dir> --topic <key>`.

- [ ] **Step 1: Write failing tests:** `annexGaps reports a topic ruling missing from its annex`; `coder sheet puts a state-scoped ruling under {state:xx}`; `coder sheet carries coder_line, not body`; `drafter sheet omits names_instruments rulings`; `writeCoderRulings refuses a hand-edited file`; `writeCoderRulings appends coder-notes.md unchanged`; `writeCoderRulings refuses when local rulings are needed and the local root is absent`.
- [ ] **Step 2: Run** `npx vitest run scripts/rulings/sheets.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** `sheets.ts` and the CLI options.
- [ ] **Step 4: Run** — expect PASS. Run `npm run rulings -- build` and `npm run check:rulings` — expect exit 0.
- [ ] **Step 5: Reader compatibility check.** Add `@check def generated_coder_rulings_cut_like_hand_written(t)` to `check_tools.py`: a generated-shape `coder-rulings.md` (banner line, then `{all}`, `{federal}`, `{state:oh}` sections) is cut by `stage5_prompts.py` exactly as the hand-written fixture at `check_tools.py:3588` is (banner dropped, the right sections kept). Run `python3 -I backend/scripts/stage5/check_tools.py` — expect `… checks pass`, exit 0.
- [ ] **Step 6: `stage5_init.py`:** write `coder-notes.md` (the comment line it writes today, with "notes and bill readings go below") instead of copying the standing template, then run `npm run rulings -- build --coder-sheet <stage5> --topic <key>`.
- [ ] **Step 7: Skill text.** `season-topic-prep/SKILL.md` "Before every stage" step 1: read your role's sheet in `sheets/`, and use `npm run rulings -- find` for anything else; RULINGS.md stays the full reference. `research-stances/SKILL.md`: each of rules 1–13 that is a dated ruling (for example 2026-08-24, 2026-09-22, 2026-11-02) becomes a repo store file with role `researcher`; the card's rule list is replaced by "Read `../season-topic-prep/sheets/researcher.md`", which is generated with full text. Blindness: add `.claude/skills/season-topic-prep/rulings/`, `rulings-local/` and `one-person-cases.*` to the drafters' forbidden list in `reference/stage1-2-test-set-and-drafts.md` (and to `topic:blindness-check`'s path list, if it keeps one).
- [ ] **Step 8: Commit.**

### Task 6: Convert the two topic coder sheets (local)

**Files (local, under `~/Documents/GitHub/.planning/research/`, not committed to ev-accounts):**
- Create: `rulings-local/<topic>.<slug>.md` for rulings that name a person; `s3-prep-<topic>/stage5/coder-notes.md`
- Modify: `s3-prep-<topic>/stage5/coder-rulings.md` (becomes generated), bill tables via `bill_table.py settle`
- In the repo: create `.claude/skills/season-topic-prep/rulings/<topic>.<slug>.md` for topic rulings that name no person; create `backend/scripts/rulings/coder-diff.ts` + test.

**Interfaces:**
- Consumes: `writeCoderRulings` (Task 5), `answer`-style front matter (Task 4), `bill_table.py settle` (exists).
- Produces: `coderDiff(oldText: string, newText: string, billTables: string[]): string[]` — every non-empty line of the old file's `{all}`, `{federal}` and `{state:xx}` sections that appears neither in the new file nor as a bill's `question`/`answered` in a given bill table; CLI `coder-diff <old> <new> [--bill-table <json>]…`.

- [ ] **Step 1: Write the failing test** `coderDiff lists exactly the dropped lines` (fixture with three old lines, one moved to notes, one to a bill table, one dropped → returns the dropped one).
- [ ] **Step 2: Run, implement, run** — FAIL then PASS. Commit `coder-diff.ts` and its test.
- [ ] **Step 3: Save the old files:** copy each `coder-rulings.md` to `coder-rulings.before-rulings-store.md` beside it.
- [ ] **Step 4: Sort each section** of gun-policy (562 lines) and voting-rights (219 lines) into: ruling (a store file; `names_people` true → local root; `coder_line` = the old coder-facing text verbatim, so nothing a coder read is lost), note or digest (copied verbatim into `coder-notes.md` under its old heading and tag), bill reading (`bill_table.py settle <state table> <bill id> --answer "<old text>"` when that state has a table and the bill is in it; otherwise into `coder-notes.md` under `## Bill readings {state:xx}`). A "not a coder rule yet" entry → `status: waiting` with `takes_effect_with`. A superseded entry → `replaced` with `replaced_by`.
- [ ] **Step 5: Generate** both files with `npm run rulings -- build --coder-sheet … --topic …`.
- [ ] **Step 6: Control.** `npm run rulings -- coder-diff <before> <new> --bill-table …` must print nothing for both topics. First watch it fail: delete one line from `coder-notes.md`, run, see that line listed; restore. Then rebuild one past state's coder prompt (gun-policy Missouri; voting-rights Utah) with `stage5_prompts.py` from the before and after files and diff the rulings part: every difference is listed in the PR for Chris.
- [ ] **Step 7: Commit** the repo-side ruling files only (`.claude/skills/season-topic-prep/rulings/<topic>.*.md`); `npm run check:rulings` exit 0. The PR asks Chris (or Chris Cantrell) to read the drafted `question` and `coder_line` fields of the converted rulings once.

### Task 7: The lessons step

**Files:**
- Create: `backend/scripts/rulings/lessons.ts`, `backend/scripts/rulings/lessons.test.ts`
- Create: `.claude/skills/season-topic-prep/lessons/README.md`, `.claude/skills/season-topic-prep/reference/lessons-and-scorecard.md`
- Modify: `.claude/skills/season-topic-prep/SKILL.md` (stage table row "End of every stage"), `reference/monday-and-tracker.md`, `templates/stage5-job-finish.md`, `.claude/skills/research-stances/SKILL.md` (final step)

**Interfaces:**
- Produces: lesson file `lessons/<YYYY-MM-DD>-<topic>-<stage>-<n>.md` with front matter `{ date, topic, stage, unit?, what_happened, suggested_change, seen_in: string[] }`; CLI `npm run lessons -- add --topic --stage [--unit] --what "<text>" --change "<text>"` (refuses empty fields), `lessons due` (exit 1 when 5 or more lesson files exist, printing the count), `lessons list` (grouped by stage). npm script `"lessons": "tsx scripts/rulings/lessons.ts"`.

- [ ] **Step 1: Write failing tests:** `add writes a file with all fields`; `add refuses an empty change`; `due exits 1 at five lessons and 0 at four`.
- [ ] **Step 2: Run, implement, run** — FAIL then PASS.
- [ ] **Step 3: Write `reference/lessons-and-scorecard.md`:** the routing table from spec §6.6 verbatim; the rule that the first four routes are edited in the same run and a step lesson is only filed with `npm run lessons -- add`; no person's name in a lesson (the repo is public); the review: run when `lessons due` exits 1 or once per season, promote a lesson seen in two or more runs to a skill-text change in one PR for Chris, delete one fixed or unseen for a season, and say in the PR whether the skill text grew.
- [ ] **Step 4: Point every stage end at it:** the SKILL.md stage table, `monday-and-tracker.md`, `stage5-job-finish.md` and the research-stances card each gain one line: "Last: the lessons step and the scorecard row (reference/lessons-and-scorecard.md)".
- [ ] **Step 5: Commit.**

### Task 8: The scorecard

**Files:**
- Create: `backend/scripts/stage5/scorecard.py`
- Modify: `backend/scripts/stage5/close_state.py` (call it at the end of leg B), `backend/scripts/stage5/check_tools.py` (two `@check`s), `reference/lessons-and-scorecard.md` (the command for non–Stage 5 stages)

**Interfaces:**
- Consumes: `stage5_usage.read(path, since, until)` and `stage5_usage.units(tot)`; `close_state.read_session(path)` for questions and waits.
- Produces: `python3 -I scripts/stage5/scorecard.py add --topic k --stage s [--unit xx] --session <jsonl>... [--in-scope N --placed N --blank N] [--proposals id,id] [--one-person N] [--lessons N] [--out <tsv>]`. Default `--out ~/Documents/GitHub/.planning/research/scorecard.tsv`. Header, exactly: `date	topic	stage	unit	sessions	weighted_units	hours	questions	proposal_ids	waits_5min	in_scope	placed	blank	one_person	lessons`. `hours` = last turn time − first turn time across the sessions. A missing count is written as empty, never 0.

- [ ] **Step 1: Write failing checks:** `scorecard_writes_header_once_and_appends` (two adds → header + 2 rows); `scorecard_leaves_unknown_counts_empty` (no `--placed` → empty cell, not `0`).
- [ ] **Step 2: Run** `python3 -I backend/scripts/stage5/check_tools.py` — expect the two FAIL.
- [ ] **Step 3: Implement** `scorecard.py`; make `close_state.py` (leg B) call it with the counts it already measures.
- [ ] **Step 4: Run** — expect all checks pass.
- [ ] **Step 5: Commit.**

### Task 9: One-person cases

**Files:**
- Create: `backend/scripts/stage5/one_person.py`
- Modify: `backend/scripts/stage5/summary-write.ts` (the `review` verdict, around lines 196–201 and 297), `backend/scripts/stage5/bill_table.py` (`questions`: the person part), `backend/scripts/stage5/check_tools.py`, `.claude/skills/season-topic-prep/STAGE5.md` ("Disagreements go to the runner" bullet), `STAGE5-RUN-CARD.md`

**Interfaces:**
- Produces: `python3 -I scripts/stage5/one_person.py add --stage5 <dir> --person <politician_id> --unit xx --cause <short-key> --findings id,id --sides "<code a>|<reason a>" "<code b>|<reason b>" --from <tool>`; appends to `<stage5>/one-person-cases.tsv` (header: `date	person	unit	cause	findings	side_a	side_b	from`). `one_person.py group --stage5 <dir>` writes `one-person-cases.md` (groups by `cause`, largest first) and prints, for each group of 3 or more without an open proposal, the `npm run rulings -- propose` command with the group's cause, count and two example rows filled in, for the session to complete the readings and recommendation.
- Also produces: `one_person.py recode --stage5 <dir> --cause <key> --out <ids file>` — writes the person ids of that group, for re-coding once Chris accepts the group's ruling.
- Changes in behaviour (spec §6.4): a summary both Claude checks read differently is withheld (treated as not shown) and added as a case, instead of the `review` stop; a person `bill_table.py questions` lists for Yes acts on both sides of the middle rung stays blank and is added as a case, instead of a runner question. Bill questions (flagged bills) still go to the runner as proposals: they are kind-of-record questions.

- [ ] **Step 1: Write failing checks:** `one_person_add_appends_a_row`; `one_person_group_orders_largest_first`; `one_person_group_prints_a_propose_command_only_at_three_or_more`; `one_person_recode_writes_only_that_causes_ids`; `bill_table_questions_lists_two_sided_people_as_cases_not_questions`.
- [ ] **Step 2: Run** `check_tools.py` — expect the four FAIL.
- [ ] **Step 3: Implement** `one_person.py`; change `bill_table.py questions` to call `one_person.py add` for the two-sided people and write only bill questions to `--out`.
- [ ] **Step 4: `summary-write.ts`:** a `review` verdict becomes `withheld`; append the case via `one_person.py add --cause summary-checkers-disagree`; keep `review.md` as the case's evidence file. Add a vitest case in the existing summary-write tests: `two checks disagree → withheld and one case row`. Run `npx vitest run scripts/stage5` — PASS.
- [ ] **Step 5: Run** `check_tools.py` — expect all pass.
- [ ] **Step 6: Skill text:** STAGE5.md and the run card: one-person cases never stop a run; `one_person.py group` runs at the end of each state, before the lessons step; the re-test card (voting-rights rung-5 kind) adds its disagreements with `--cause fresh-vs-saved-code`.
- [ ] **Step 7: Commit.**

### Task 10: Tracker shows open proposals, one-person groups and the trend (local)

**Files (local, not in ev-accounts):** `~/Documents/GitHub/.planning/s3-tracker/build-data.mjs`, and the tracker page's `index.html` in the artifact.

**Interfaces:**
- Consumes: `npm run rulings -- open` (Task 4) output, `one-person-cases.md` per topic (Task 9), `scorecard.tsv` (Task 8).
- Produces in `data.json`: `proposals: { topic, id, question }[]`, `onePerson: { topic, groups: { cause, count }[] }[]`, `trend: { topic, runs: { date, questions, already, one_person }[] }[]`, where `already` counts that run's `proposal_ids` whose answer is `already`.

- [ ] **Step 1:** Extend `build-data.mjs`; run it; confirm `data.json` holds the three keys with today's values (zero proposals is a valid result — say so).
- [ ] **Step 2:** "What waits on me?" lists open proposals and one-person groups; each topic row gains "questions per run" and "one-person cases per run".
- [ ] **Step 3:** Republish the tracker artifact (read it first; base_version from `get_artifact`).

### Task 11: Pull requests and the end-to-end check

- [ ] **Step 1: PRs, in order**, each with `npm run test:unit`, `npm run check:rulings` and `check_tools.py` green: (a) Tasks 1–2; (b) Tasks 3–4; (c) Task 5; (d) Task 6 repo part (the converted topic rulings for Chris's read); (e) Tasks 7–8; (f) Task 9. Merge the base into the branch before each.
- [ ] **Step 2: End-to-end on one real question.** Use the open federal-resolutions question from the tracker: `find` it (expect no settling ruling), `propose` it with `searched` and `nearest`, confirm `open` and the tracker list it. Stop there: the answer is Chris's.
- [ ] **Step 3:** Update `.planning/todos/` with a one-line handoff: projects 2–4 not started; this plan's PR numbers.
