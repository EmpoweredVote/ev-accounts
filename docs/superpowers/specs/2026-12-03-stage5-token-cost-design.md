# Stage 5 token cost — slim by default (design, 2026-12-03)

Status: **proposal, needs Chris Andrews' rulings (section 9).** Nothing here changes a skill file, a ruling or a
setting yet. Measured from the session logs on this Mac; the pilot is in section 7.

## 1. Result first

- **The cost is the Opus "main" sessions, not the helpers.** Dec 1–3, Stage 5 used 136M weighted units
  (definition in section 2). Main sessions: **50%**. Opus coder agents: 35%. Opus bill-table agents: 10%.
  Sonnet search agents: 4%.
- **The tool that fixes this already exists and was not used.** `desk.py` + `leg.py` (Nov 13–21) run Stage 5 as
  slim headless sessions that start at about 7,000 tokens and hand over at 100,000. The logs show slim legs running
  Nov 13–23 and none on Dec 1–3 (apart from this pilot): Maine, the federal finish and the voting-rights work ran
  in desktop or default-terminal sessions, which start at 70,000–143,000 tokens and grow to 250,000–450,000. Chris's answer to "why": nobody remembered (the Dec 2 run card does not mention them).
- **Same work, three to four times the price per step.** Maine's set-up (Dec 1, desktop): 175 steps, 5.32M units,
  30,400 units a step. The eight set-ups run as slim legs in November: 132–225 steps, 1.36M–2.48M units,
  about 11,000 units a step.
- **Pilot (voting-rights, Minnesota, whole set-up as a slim leg, today):** 148 steps, 1.87M units, 12,600 a step,
  one automatic hand-over, 77 minutes of run time including the runner's stop. The same steps at Maine's desktop
  rate: 4.50M. **58% less.**
- **Recommendation (approach A, chosen):** make the slim path the only documented way to run Stage 5, extend it to
  the work that does not fit leg A or B (federal, re-code rounds, finishes, tool fixes), run the one interactive
  session (the desk) from the terminal with four tools, and fold the commands that main sessions still repeat into
  `run_state.py`. Ideas 1 (cheap fetchers, code checks) and 4 (read long documents once) are already in place for
  Stage 5; section 6 says what is left of them.

## 2. How the numbers were made

- Source: the JSONL session logs under `~/.claude/projects/` and `~/.claude-ev/projects/`, read by
  `backend/scripts/research-cost/session_cost.py` (new, read-only, no network or database).
- **A turn is a message id, not a log line.** The log writes one line per content block (text, each tool call),
  each carrying the same usage. Counting lines roughly doubles both turns and tokens: the largest Dec session has
  810 assistant lines but 364 turns, and 360M tokens by line but 162M by turn. 🔴 Figures quoted earlier as
  "400–680 turns" and "136M tokens for one session" should be re-measured this way before they are compared.
- **Raw context** of a turn = input + cache read + cache write tokens; a session's raw read = the sum over turns.
- **Weighted units**, as in every earlier Stage 5 review (`stage5_usage.py`): new Opus input 1, cache read 0.1,
  cache write 1.25, output 5; Sonnet counts half, Haiku 0.2. Raw context overstates cheap cache reads, so
  comparisons below use weighted units unless they say "raw".
- A "main Stage 5 session" is a top-level session that ran a Stage 5 tool (`run_state`, `run_setup`, `bill_table`,
  `wave.py`, `run_recipe`, `desk.py`, `leg.py`, `progress.ts`…). Helpers are told apart by their prompt's first line.

## 3. Where Stage 5 tokens go (Dec 1–3)

| Part | Sessions | Weighted units | Share | Raw read | Turns |
|---|---|---|---|---|---|
| Main Stage 5 sessions (Opus, desktop or terminal) | 27 | 68.2M | 50.2% | 533M | 2,443 |
| Coder agents (Opus, `wave.py`, slim) | 129 | 47.2M | 34.7% | 91M | 694 |
| Bill-table agents (Opus, slim) | 41 | 14.2M | 10.4% | 33M | 281 |
| Search agents (Sonnet, slim) | 201 | 5.1M | 3.8% | 27M | 1,469 |
| Other Stage 5 agents | 8 | 1.2M | 0.9% | 4M | 96 |

Other repo work in the same window (not Stage 5): 45 sessions, 37.8M units.

**What the main sessions spend their tool calls on** (12 main sessions of 30+ turns, Nov 25–Dec 3, 2,070 calls):

| Kind of call | Share |
|---|---|
| Inline Python or Node (`python3 - <<EOF`, `-c`) | 21% |
| A Stage 5 tool run | 21% |
| Looking at data files and folders (`cat`, `ls`, `jq`, `grep`…) | 16% |
| Other shell | 11% |
| Reading the toolchain's own code or docs | 6% |
| git / gh | 6% |
| Task-list and wrap-up calls of the desktop app | 6% |
| Reading bill texts or PDFs | 2% |
| Edits and writes | 4% |

The inline snippets are varied, not one repeated chain: the most common targets are `findings.json` (11),
`publish-report.json` (10), the tracker's `notes.json` (7) and wave `*.result.json` (7). Section 6.3 turns the
repeated ones into commands.

## 4. What a session costs before it does anything

Measured 2026-12-03 with `claude -p "Reply with the single word ok."` (Haiku, `~/.claude-ev`, this repo):

| How the session starts | First turn, tokens |
|---|---|
| Desktop app (from the logs, 27 Stage 5 sessions) | 112,000–143,000 |
| Terminal, defaults | 71,000 |
| + `--strict-mcp-config` (no MCP servers) | 54,000 |
| + `--disable-slash-commands` | 53,000 |
| + `--safe-mode` (no CLAUDE.md, skills, plugins, hooks) | 40,000 |
| `--strict-mcp-config --disable-slash-commands --tools Bash,Read,Write,Edit` (CLAUDE.md and hooks kept) | 20,000 |
| the same + `--safe-mode` (what `leg.py`/`wave.py` use, before the card) | 7,000 |

The built-in tool list is the largest single part (about 33,000 tokens between the last two "safe" rows), then MCP
servers (17,000), then CLAUDE.md, skills and plugins. Every one of these is re-read on every turn.

Tested in the same runs:
- A slim `claude -p` session has Bash, Read, Write, WebFetch and WebSearch and no MCP tools. **Stage 5 needs no MCP
  tool**: every database read and write goes through repo scripts run with Bash.
- A `--settings` hook (PostToolUse) can end a headless run at a set size (`{"continue": false}`): with the hook the
  run stopped after its first tool call; under `--safe-mode` the same hook did not run (5 turns to "DONE").
  `leg.py` does not need it: its sessions measure themselves through `leg.py log`.

## 5. What exists already (so the design does not rebuild it)

| Idea from the brief | Already in the repo | Gap |
|---|---|---|
| 1. Cheap helpers fetch, code checks, Opus judges | Search waves on Sonnet with a fetch cap (`wave.py`, search briefs); bill-text fill on Sonnet; `check_fill_quotes.py` and `verify-stance-research.ts` check quotes against fetched page bytes; chair coding on Opus `stage5-coder` waves | None for fetching. Coders are now the second cost (section 6.4). |
| 2. Automatic fresh sessions | `leg.py` (slim leg, hand-over file `CONTINUE-<leg>-<n>.md` past 100,000 tokens, chained automatically), `desk.py start/close/slim` (`slim` prints the commands for a terminal desk that starts at 6,470 tokens), `session_card.py`, `wave.py` | Not used since Nov 21. No leg for federal, re-code rounds, finishes or tool fixes. The desk runs in the desktop app, although `desk.py slim` (Nov 21, #1573) already prints the terminal command. |
| 3. Fewer turns | `run_setup.py`/`run_state.py` with `--until`/`--status` and a short REPORT at each stop; `run_recipe.py`; the bill brief | Inline inspection still 37% of main-session calls (section 3). |
| 4. Read long documents once | The bill table (Sonnet reads each bill once, Opus settles flags from it); `bill_table.py brief`; state roll-call readers in `stateRollCallEvidence.ts` | Bill-text reads are 2% of main-session calls. Small. |

## 6. Design

### 6.1 Slim by default (the main change)

1. **One way in.** The run card's first section becomes "Start here: `desk.py start`" (gun-policy) or
   `leg.py A|B` (any topic), with the rule that a desktop or default-terminal session never runs `run_setup.py`,
   `run_state.py` or `run_recipe.py` itself. Proposed text in section 8.
2. **The desk runs in the terminal, using the command that already exists.** `desk.py slim --profile … --queue …
   --next …` (added Nov 21, #1573) prints two lines: a fresh worktree, then a terminal session with five tools
   (`Bash,Read,Write,Edit,AskUserQuestion`), `--strict-mcp-config --safe-mode --disable-slash-commands`. That
   session starts at 6,470 tokens (measured Nov 21; about 9,000 with the size guard, section 9), against 112,000–143,000 in the app. Nothing new is needed
   except a pointer: `desk.py start` should print the `desk.py slim` command when it detects the desktop app
   (`CLAUDE_CODE_ENTRYPOINT=claude-desktop`). (`--safe-mode` also drops the SessionStart steward hook, so the
   desk does not see branch drift at start.)
3. **A general slim job for work that is not leg A or B.** `leg.py job --card <file> --profile … --unit
   federal|xx` runs any card through the same chain (the same slim rules, cap, hand-over and STOP lines). Cards to
   write: federal set-up and run (`run_setup --unit federal`, `run_state --unit federal`), a re-code round
   (`run_state --round`), and a "finish" card (late bills, held people, re-write). A tool fix stays a normal
   session: it is code work, not a run.
4. **Keep the cap honest.** The pilot's first session passed the 100,000 cap by 36% between log lines (section 7):
   add "log before any command that may run over a minute" to the slim rules, or set the default cap to 90,000.
5. **Topic-neutral legs.** The pilot met one gap: voting-rights' scan list sits on an unmerged branch
   (`claude/voting-rights-stage5-utah-192e32`), so leg A stopped to patch `scan_bills.py`. `desk.py start` should
   check, before it takes a lease, that the topic's lists are on `origin/master` (as it already does for readers).

### 6.2 A size guard for the sessions that stay in the app

`backend/scripts/research-cost/context_cap_hook.py` (new, tested): a PostToolUse hook that reads the session's own
transcript and
- says nothing below the warning size (it adds no tokens);
- past the warning size (default 150,000) adds one line: finish the current step, write the hand-off file, end;
  at most once per 25,000 tokens of growth;
- past the stop size (default 200,000) ends the turn with that reason (only if Chris rules for "stop", 9.3).

It is wired in only by a ruling (9.3): either in `.claude/settings.json` for every session in this repo, or only
in the desk's command line (`--settings`). It costs nothing in the starting context.

### 6.3 Fewer turns: commands for what main sessions still do by hand

From the inline snippets in section 3, each a read-only command on `run_state.py`:

| Command | Replaces |
|---|---|
| `run_state.py … --person <id or name>` | reading one person's findings, codes, search file and verifier verdict across 4–6 files (`findings.json`, `publish-report.json`, `research.csv`, `evidence.csv`) |
| `run_state.py … --wave <dir>` | reading each `*.result.json` and `.err` after a wave; prints one line per agent and the failures |
| `progress.ts --topic … --state xx --line` | reading the tracker's `data.json`/`notes.json` for one state |

Each prints at most 40 lines. Estimated effect: about 60–90 of 2,070 calls (3–4%) in the window. This is small
next to 6.1; build it only with 6.1.

### 6.4 Coders (the second cost) — measure, do not change yet

Coder agents were 35% of Dec 1–3. Each starts at about 19,000 tokens and reads 110,000–200,000 tokens of brief and
evidence (median context 140,000–200,000 over 4–8 turns). Chair coding stays on Opus. Two levers that keep it on
Opus, for a later round: (a) code record-only people by script where the standing check passes (California: 99 of
101 matched, `record_script` in the profile now does this for some topics — measure how many coders it removes);
(b) send the coder only the bills its person voted on (the brief already does this for most states; check the
voting-rights batches, whose context reached 230,000). The Dec 1–3 figures predate EmpoweredVote/ev-accounts#1742
(merged 2026-12-03), which sends coders only the coding parts of RULINGS.md (about 46 KB of 59 KB for gun-policy);
re-measure coders after it.

### 6.5 Rejected

- **A new per-step driver (approach B).** One fresh session per `run_state` step would start more sessions (each
  re-reading the card, about 13,000 tokens) for little more saving than a 100,000 cap, and duplicates `leg.py`.
- **Guard only (approach C).** Leaves sessions starting at 112,000–143,000 tokens.
- **Spotify "shunt".** Needs a paid Portal account and attacks large file reads, which are 1–3% of tokens.

## 7. Pilot — voting-rights, Minnesota, leg A (set-up), slim

Run 2026-12-03 with `leg.py A --profile <voting-rights>/topic-profile.json --state mn`, unchanged from master.
Part 1, 22:16–23:06 UTC: steps A0–A8, ending at stop 1 (`mn/desk/QUESTION-A-1.md`: 11 questions, 18 open flags,
221 stub bills). The runner answered "1-11 as recommended", passed word for word with `leg.py A … --say`.
Part 2, 23:32–23:35 UTC (resumed session): rulings recorded in `coder-rulings.md`, 18 flags settled, `check` 0
problems, `mn.json` quirks added, leg A committed and closed: `DONE A`. No database write (`STAGE5_NO_DB_WRITE=1`).

**Result: the whole set-up's own steps cost 1.87M units, 12,600 a step — 58% less than the same number of steps at
Maine's desktop rate.**

| | Pilot: voting-rights MN, slim leg A | Maine gun-policy set-up, desktop (Dec 1) | Gun-policy legs A, slim (Nov 13–21, 8 states) |
|---|---|---|---|
| Sessions | 2 (one automatic hand-over) | 1 | 1–3 a leg |
| Steps (turns) | 148 (99 + 49) | 175 | 132–225 |
| First turn | 18,000 / 20,000 | 122,000 | about 13,000 with the card |
| Median turn | 87,000 / 69,000 | 215,000 | — |
| Largest turn | 136,000 | 365,000 | — |
| Main-session units | **1.87M** | **5.32M** | 1.36M–2.48M (gun-policy Minnesota 2.48M, 225 steps) |
| Units a step | **12,600** | **30,400** | about 11,000 |
| Helper waves (units) | 3.44M: bill-text fill 2.58M (14 Sonnet), bill table 0.45M (3 Opus), triage 0.41M (1 Opus) | not in this session | 0.74M–5.09M |
| Whole leg A, per person | 5.31M, 26,200 (203 people) | — | gun-policy Minnesota 7.57M (2.48M + 5.09M waves) |

- If the pilot's 148 steps had run at Maine's 30,400 a step they would have cost 4.50M: **2.63M (58%) saved on
  the main session**. Gun-policy Minnesota's own slim leg A (Nov) cost 11,000 a step over 225 steps: the pilot
  matches the earlier slim legs, not the desktop runs. Maine's figure includes its own tool fixes; so does the pilot's (below), so the work is
  comparable in kind, not identical.
- The hand-over worked as designed: session 1 wrote `CONTINUE-A-1.md` and session 2 started at 20,000 tokens and
  finished the leg without a question to the desk.
- **The cap overshot**: session 1 reached 136,000 against a 100,000 cap, because the size is only checked when the
  leg logs a step, and long steps passed between log lines. Fix in 6.1: the slim rules ask for a log line before
  each tool run that takes over a minute, or `leg.py` lowers the default cap to 90,000.
- **Stops off the card (findings, each fixed by the leg in this worktree, not committed):** voting-rights' scan
  list missing from master (`scan_bills.py`); four Minnesota vote wordings the roll-call fetch did not know
  (`fetch-legislature-rollcalls.ts`); `bill_merge` wanting the official page beside each text; the store's name
  form for a special session (`-S6-2020`); `bill_merge` refusing files its own failed run wrote. Two notes the card
  asks for before a step were written late (`triage-note.md`, `billtable-note.md`).
- **Two tool faults in the slim path itself:**
  - **The leg commits on whatever branch its worktree holds.** It committed Minnesota's 256 files (`d34d19e46`) on
    this spec's branch. Moved by hand to `feat/stage5-voting-rights-mn` (worktree `_worktrees/ev-accounts/vr-mn`,
    not pushed). Fix: `desk.py start` and `leg.py` make or require a state branch and refuse a branch with an open
    pull request.
  - **`close_state.py` measured the wrong session**: it reported 6.44M units, 31,707 a person, from the newest
    transcript in the project folder, which was this desk session, not the leg's. Fix: read `leg-A.json`'s
    `sessions` list. The figures above come from `session_cost.py` over the leg's two sessions and wave folders.
- **Open item from the leg:** Q9 (bring in Klobuchar) is recorded but not applied: `results_scope` has no keep hint
  for "new winner, other level".
- **Not measured:** quality. Nothing is coded yet; Session B is not run.

## 8. Proposed text changes (not made; other sessions own these files)

**`.claude/skills/season-topic-prep/STAGE5-RUN-CARD.md`** — new first section:

> ## Start here
>
> Run Stage 5 only as slim sessions. Gun-policy: `python3 -I scripts/stage5/desk.py start --profile $P --queue
> <queue>` from a terminal desk: run the two lines `desk.py slim --profile $P --queue <queue> --next <NEXT.md>`
> prints. Any topic: `python3 -I scripts/stage5/leg.py A|B --profile $P --state xx --state-name
> <Name>`. Federal, re-code rounds and finishes: `leg.py job --card <card>`. 🔴 A desktop-app session never runs
> `run_setup.py`, `run_state.py` or `run_recipe.py` itself: one step there costs about three slim steps (Maine
> set-up 30,400 units a step; slim legs about 11,000).

**`STAGE5.md`**, "Slim sessions": change "Sessions A and B **may** run as slim sessions" to "**run** as slim
sessions", and add the job card for federal and finishes.

**`SKILL.md`** (season-topic-prep), Stage 5 pointer: one line, "Stage 5 runs from the run card's Start here",
in the "## Stage 5 — code everyone" section (EmpoweredVote/ev-accounts#1742 keeps that section word for word in its
new short card; whichever PR lands second adds the line there).

**`research-stances/SKILL.md`**: none needed for Stage 5. (Its "Why inline" reason 1, "no MCP server is bound
inside a sub-agent", is no longer true of the skill: it uses no MCP tool, only repo scripts through Bash. That
matters only if research-stances is ever run slim; not proposed here.)

## 9. Rulings needed from Chris

**Ruled 2026-12-03** (RULINGS.md "Stage 5 runs only as slim sessions"): 9.1 yes, slim is the rule, in effect once the
two pilot faults are fixed; 9.2 the desk runs in the terminal from `desk.py slim`; 9.3 (b) and (d): warn at 150,000,
end the turn at 200,000, wired only by `--settings` on the desk's line. That line drops `--safe-mode`, which switches
every hook off, for `--setting-sources ''`: measured 9,000 tokens at the start with CLAUDE.md, against 6,000 with
`--safe-mode`, and the hook fires; 9.4 approved as listed, each item its own PR; 9.5 settled (#1745).

1. **Slim is the rule, not an option** (Stage 5): Sessions A, B, federal, rounds and finishes run as `leg.py`
   sessions; a desktop session never runs the Stage 5 run tools. Changes STAGE5.md's "may" (ruling 2026-11-13).
2. **The desk runs in the terminal**, started from the lines `desk.py slim` prints (6.1(2)). The app stays fine for tool-fix
   and review sessions.
3. **Size guard:** (a) warn only, or (b) warn at 150,000 and end the turn at 200,000; and (c) every session in this
   repo (`.claude/settings.json`) or (d) only the desk (`--settings` on its command line).
4. **Build list, in order:** the two slim-path faults from the pilot (a leg's own state branch; `close_state.py` reading `leg-A.json`); `leg.py job` and its three cards; the desk start-up check for the topic's lists; the
   three `run_state.py` read commands; then re-measure with `session_cost.py` over the next two states.
5. **Minnesota (voting-rights):** settled. Leg B ran as the first state under the slim rule, 202 outcomes were
   written and 86 approved, and the lease is released (PR #1745). The close-out's 22.60M units (111,309 a person)
   overstate the main-session share: the desk session counted there also wrote this spec.

## 10. Files in this PR

- `backend/scripts/research-cost/session_cost.py` — the measurement (per message id; raw and weighted).
- `backend/scripts/research-cost/context_cap_hook.py` and `test_context_cap_hook.py` — the guard and its checks
  (7 checks; a tamper that moved the stop size made `test_stop_ends_run` fail, then passed again on restore).
- This spec.
