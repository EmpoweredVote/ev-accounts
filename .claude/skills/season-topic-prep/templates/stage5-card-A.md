# Session A card — {{TOPIC}}, {{STATE}} (`{{xx}}`) — set-up

Made {{DATE}} by `session_card.py` from `{{PROFILE}}`. **This card is the session's reading.** Do not read the skill
file, STAGE5.md, the runbook or the tools README from end to end: open only the section a step names.

- `R` = `{{R}}`
- `S` = `{{S}}`
- `L` = `{{S}}/legiscan`
- `C` = `{{S}}/{{xx}}/cited-law`, A5's cited-law run (its commands read `$C`: run `C=` as A5 does in each new shell)
- Tools run from `{{BACKEND}}` (its `.env` linked to the main checkout's; never print it).
- Full text when a step says so: `{{SKILL}}/STAGE5.md` (cited as "STAGE5 §n") and
  `{{BACKEND}}/scripts/stage5/README.md` ("README").
- Templates: `{{SKILL}}/templates/`.
- This session ends with `{{S}}/{{xx}}/HANDOVER-A.md`. Session B is a separate fresh session; its card is `{{CARD_B}}`.

## Hard rules

- No database write in session A: read-only queries.
- Opus decides every judgment (core bills, name matches, the bill table). Sonnet only reads bill text.
- Never name a political party. Never infer a stance from silence.
- Own worktree; scan staged changes for secrets; commit by `--pathspec-from-file`; confirm with `git log -1 --stat`.
- One folder per state for anything a tool writes in bulk: `{{S}}/{{xx}}/…`. Never import from a folder that holds
  other states' files.
- A stop that is not listed below is a finding: write down what caused it. Report in plain English, result first.

## This legislature

{{#LEG}}
From `{{LEG_PATH}}` (facts about the legislature, shared by every topic):

{{LEG_SUMMARY}}
{{/LEG}}
{{^LEG}}
No legislature profile is on file for `{{xx}}` yet, so this session learns its hosts, vote layout and text marks
by hand and writes them down at hand-over (step A6).
{{/LEG}}

## Settled, do not ask again

{{SETTLED}}

## Runner stops in this session

| # | When | The runner decides |
|---|---|---|
| 1 | After the bill table, **only while** `{{PROFILE}}` lacks `"bill_readers_calibrated": true` | Every flagged bill the rulings do not settle. |

With the readers calibrated there is no stop: what waits on the runner goes on the list (SKILL.md "The list").
Both-sides people are one-person cases, never asked. Never wait for stop 1 inside this session: write the question
sheet and the hand-over first (A6), ask, and apply the answers as the last act.

## Steps

**A0. Start.** Note the UTC start time. Take the lease:

```bash
npm run steward --prefix backend -- claim state:{{xx}} --label "{{LABEL}} {{STATE}}"
```

**A1 to A5 are one tool.** It runs the set-up in order and stops only where you are needed, with the reason and the
`--from` to resume with. Its header lists the eight steps; each one's full output is in `{{S}}/{{xx}}/setup/step-<n>.log`.
🔴 Never copy another state's script, prompt or brief by hand for a step it runs: that is how a copy kept another
state's words. Run it in the foreground, again after each stop:

```bash
python3 -I scripts/stage5/run_setup.py --profile {{PROFILE}} --state {{xx}} [--from N] [--seats <lower>,<upper>]
```

What stays yours, at its stops (exit 10: work for you; exit 4: the runner's material is ready; exit 2: a fault, or
a check that proved blind):

- **1 roster.** Read the lines the step names: check every `NAME-MATCH` by hand, and each close race and each
  sitting person dropped. A row the rules miss goes in `{{S}}/{{xx}}/scope-hints.json` (keys in `results_scope.py`'s
  header), with who decided and when; then `--from 1`. Leg B copies this roster over the shared one: never edit
  `roster.tsv` by hand. Detail: STAGE5 §1.
- **2 scan.** Pick the core set from contested floor votes by hand (`{{S}}/legiscan/core-bills-{{xx}}.json`). Detail:
  STAGE5 §3a.
- **3 link.** 🔴 A legislator with no `idmap.tsv` line has **no votes on file**, and nothing else says so. The file is
  rebuilt from the member-id map; never edit it. Check each lead in `{{S}}/legiscan/idmap-leads-{{xx}}.tsv` on name
  **and chamber** against the legislature's own list. Fix it with a `manual` map row (a migration) or a name override
  for `convert.py`, or write why not in its `decision` column (`refused: a namesake …`). A member seated after the newest dataset goes in
  `{{S}}/{{xx}}/no-legiscan-record.tsv` (`<politician_id>\t<reason>`).
- **4 sponsors.** Read the "re-file trim" line. A note for the triage agent about this state's titles goes in
  `{{S}}/{{xx}}/triage-note.md` before the step.
- **5 texts.** The state's own text fetch, `{{S}}/legiscan/scripts/fetch_texts_{{xx}}.py`: write it if there is none
  (which version to read, and how new and struck words are marked, are this legislature's). Note both for the hand-over.
- **6 fill.** `{{S}}/legiscan/FILL-BRIEF-{{xx}}.md`, in this legislature's own words. 🔴 It keeps the change marks in
  `operative_text` as `[-struck-]` `{+added+}` (W1 2026-12-18). On a miss, fix the fetch or the fill, never the check.
- **7 store.** 🔴 **A core bill with no readable text is settled here, not in session B** (Colorado: 66 people coded
  again). Where `robots.txt` allows the bill's page, save the legislature's own summary and merge it as
  `bill_merge.py`'s header says; `check` then wants its row flagged for A5.
  After the pre-fill, every person it reports with no vote must be a non-legislator or in the no-record file.
- **8 table.** A state's note on how its texts mark changes goes in `{{S}}/{{xx}}/billtable-note.md` before the step.
  `check` must end at 0 problems. Then:

**A5. Flags.** `{{S}}/bill-questions-{{xx}}.md` lists every flagged bill and bills older than the data on disk.
🔴 **A flag keeps that bill's people out of the record script; never write an answer into `flag`.** Detail: STAGE5 §3b.

1. **First**, `settle` each flag the rulings in `{{S}}/coder-rulings.md` settle, citing the ruling id:

```bash
python3 -I scripts/stage5/bill_table.py settle {{S}}/bill-table-{{xx}}.json <bill id>...|--all --answer "<the ruling, or the runner's words>"
python3 -I scripts/stage5/bill_table.py check {{S}}/bill-table-{{xx}}.json --ids {{S}}/batches/{{xx}}-ids.txt
```

2. **Then** the law each flagged bill repeals (README "Cited law"; spend without asking, no money cap, Chris
   2026-12-15), then two blind Opus readers and the decision checker decide the rest (say the token cost first):

```bash
C={{S}}/{{xx}}/cited-law
python3 -I scripts/stage5/cited_law.py needs --table {{S}}/bill-table-{{xx}}.json --flagged --ds {{S}}/legiscan/ds --out $C/needs.tsv
# Each round, in this order: locate; the wave ONLY if locate wrote jobs; then prove, ALWAYS (also when locate wrote
# none). Repeat the round until locate writes no jobs, two rounds at most; never the wave twice without locate between.
python3 -I scripts/stage5/cited_law.py locate --needs $C/needs.tsv --out $C
python3 -I scripts/stage5/wave.py $C/collect/jobs.tsv --out $C/collect/wave --add-dir $C/located
python3 -I scripts/stage5/cited_law.py prove --needs $C/needs.tsv --located $C/located --wave $C/collect/wave --research {{R}} --ds {{S}}/legiscan/ds --topic {{TOPIC}}
```

   `NO DATE <bill>`: date it from a record in `$C/dates.tsv` (`bill  date  source`) and pass
   `--dates` to `needs` and `prompts`, or leave it. `locate` exit 3 (`GUARD`): stop; a finding. `prove` exit 4
   (`RETRY`, `NOT LOOKED UP`): run another round. On exit 0, after `npm run source-store -- validate`, commit
   `backend/data/source-store/law/…` and `dead-ends.jsonl`. Then (`prompts` refuses a need never looked up):

```bash
python3 -I scripts/stage5/bill_readers.py prompts --profile {{PROFILE}} --table {{S}}/bill-table-{{xx}}.json --out {{S}}/{{xx}}/readers --state {{xx}} --ds {{S}}/legiscan/ds [--dates "$C/dates.tsv"]
python3 -I scripts/stage5/wave.py {{S}}/{{xx}}/readers/jobs.tsv --out {{S}}/waves/{{xx}}-readers --add-dir {{S}}/{{xx}}/readers
python3 -I scripts/stage5/checker.py decide --profile {{PROFILE}} --table {{S}}/bill-table-{{xx}}.json --dir {{S}}/{{xx}}/readers
python3 -I scripts/stage5/checker.py apply --profile {{PROFILE}} --table {{S}}/bill-table-{{xx}}.json --dir {{S}}/{{xx}}/readers
```

   The checker (reference/decision-checker.md) settles a bill only when the readers agree, precedent and the impact
   check allow it and a third model agrees; every other bill stays flagged with a list item (`bill-split`, `fault`,
   `question`), never a stop. `apply` refuses while the profile lacks `"bill_readers_calibrated": true` (Chris's
   switch): then run `checker.py spot seal --profile {{PROFILE}} --dir {{S}}/{{xx}}/readers` 🔴 before the sheet goes to
   Chris, never show him the decisions, and write the bills, with the people each affects, in
   `{{S}}/{{xx}}/STOP1-QUESTIONS.md` for stop 1.
3. A bill older than the data on disk holds its people (Oregon: 9 at step 7): a `fault` item (`--blocks none
   --bills <id>`), answered by `bill_table.py settle <id> --answer "<his words>" --by "<Chris …>"`.

**A5b. Probe the write.** Stubs and roll-call hosts are not asked: stubs stay unfilled (yes #1 approved the triage),
and roll calls come from the legislature profile's hosts.

1. Read each host's `robots.txt` and fetch one roll-call page (a host the profile marks "blocked" needs no probe).
   One the reader cannot open is a `fault` item (`waiting.py add --kind fault --blocks step`).
2. Does every core-bill vote of an in-scope person carry a chamber, a date and a tally? List any without.

**A6. Hand-over, then stop 1 (only when not calibrated).** Write `{{S}}/{{xx}}/HANDOVER-A.md` (ten parts, below).
🛑 **Stop 1:** show the questions. On the answers (or Chris's answer to a list item): write each one word for word under `## {{STATE}} notes {state:{{xx}}}`
in `{{S}}/coder-notes.md` (never in `coder-rulings.md`: it is generated, and a hand edit there is refused), naming
every person a ruling is about; then rebuild the sheet with `npm run rulings --prefix backend -- build --coder-sheet {{S}} --topic {{TOPIC}}`.
An answer that is a general rule (it would settle the same question for another person, state or topic) is also
proposed (`npm run rulings --prefix backend -- propose …`, SKILL.md "How to ask for a ruling"), so it becomes a precedent.
Add a `per_vote` entry with `votes` (date, chamber, rung of each) to a bill-table
row when a ruling reads a vote differently; run `check` again; add the answers to the hand-over. Then write down what this session learned about the legislature, for
every later topic: edit `{{LEG_PATH}}` (or start it with `python3 -I scripts/stage5/legislature.py new {{xx}} --name "{{STATE}}"`),
set `verified` to today, and run `python3 -I scripts/stage5/legislature.py check {{xx}}`. Facts about the legislature
only: no topic, no rung, no person. Commit it with the store files, by pathspec. Then close out:

```bash
python3 -I scripts/stage5/close_state.py --profile {{PROFILE}} --state {{xx}} --leg A \
  $(python3 -I scripts/stage5/leg.py sessions --profile {{PROFILE}} --state {{xx}})
```

## HANDOVER-A.md — ten parts, one page

1. Header: state, topic, season id, revision id, codebook; start and end (UTC); lease and expiry; worktree, branch,
   commits.
2. Usage: this session's transcript path and every wave folder it ran.
3. Roster: counts by scope, people leaving, close races, the two files of step A1.
4. Bills, with counts: scanned, core, sponsor candidates, triage fill / stub / skip, re-file trim, final core,
   texts filled and missing.
5. Name fixes: each lead fixed (map row or name override) and each refused, from `idmap-leads-{{xx}}.tsv`.
6. Bill table: path, `check` result, flagged, settled by earlier rulings, cited law (needs, proven, reused, not
   found, and any `GUARD`), settled by the readers, list items filed,
   the runner's answers word for word with the date, every `per_vote` entry.
7. Legislature quirks: "see `{{LEG_PATH}}`", plus only what is new or changed since it was verified, and the result
   of the two probes in A5b.
8. Open items.
9. Checks passed.
10. Session B's card: `{{CARD_B}}`.
