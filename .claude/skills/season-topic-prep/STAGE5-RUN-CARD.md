# Stage 5 run card — one page, one state

Read this instead of the tools' code. Every flag you need is here. If a command is missing, add it to the tool and to
this card; do not read a script to learn its flags, and do not write a one-off script for something below.
Run all commands from your own worktree's `backend/`. `P=<stage5>/topic-profile.json`, `xx` = the state.

## Start here (ruling 2026-12-03)

Stage 5 runs only as slim sessions. The desk runs in a terminal: run the two lines that
`python3 -I scripts/stage5/desk.py slim --profile $P --queue <queue> --next <NEXT.md>` prints (they carry the size
guard). Legs: `leg.py A|B --profile $P --state xx --state-name <Name>`. 🔴 A desktop-app session never runs
`run_setup.py`, `run_state.py` or `run_recipe.py`: it is for tool fixes and reviews.

## See where a state stands (reads only, no model use)

```bash
python3 -I scripts/stage5/run_state.py --profile $P --state xx --status
```

Instead of inline Python: `--person <id or name>`, `--wave <dir>`, `--line` (the tracker row); each prints at most
40 lines.

## Which bills matter (never page bill texts)

```bash
python3 -I scripts/stage5/bill_table.py brief <stage5>/bill-table-xx.json --out <stage5>/xx/bill-brief.md
```

One line per bill (its fields: the tool's docstring); steps A8 and B1 write it for you. Open one bill's text only for
a bill whose line shows a flag, a `NO ROSTER` vote, a rung that disagrees with its title, or an amendment header with
no text version saved.

## Session A — set-up: `run_setup.py --profile $P --state xx [--from N] [--until N]`

| Exit | Step | Stop | What you do |
|---|---|---|---|
| 10 | 2 scan | core set of bills needed | Pick contested floor votes into `core-bills-xx.json` (judgment). Resume `--from 2`. |
| 10 | 3 link | a member has no vote line | Add the line by id; never by name only. Resume `--from 3`. |
| 10 | 5 texts | no `fetch_texts_xx.py` | Write the state's text fetch (which version to read is a fact of the legislature). |
| 10 | 6 fill | no fill brief, or a quote the text lacks | Write `FILL-BRIEF-xx.md`; fix the quote. A passing control is a blind check: tell the runner. |
| 4 | 8 table | flags to settle | `bill_table.py settle <id>… --answer "<ruling>"` for what the rulings settle; then the cited law (`cited_law.py` needs, locate, wave, prove) and the two readers (`bill_readers.py`, card A's A5) when the profile says `bill_readers_calibrated`, else the stop 1 sheet. Both-sides people are one-person cases. |

Mechanical, never a step of yours: roster, scan, store copy, merge, table join, check and its control, questions.

**Federal:** `run_setup.py --profile $P --unit federal` — 1 roster (the federal roster minus everyone with a Season 3
outcome; exit 4: executive officials and "Candidate for U.S. Senate" seats are kinds of record: look them up, else
propose and hold those people, out of `batches/us-roster.tsv` and `us-ids.txt`, then `--from 2`), 2 split, 3 bills, 4 table (exit 4: settle flags, as step 8).
Then Session B with `--unit federal` in place of `--state xx`.

## Session B — run: `run_state.py --profile $P --state xx [--from N] [--until <step>]`

Steps: 1 record, 2 plan, 3 search, 4 recode, 5 code, 6 adopt, 7 check. `--until` takes a number or the name.
A topic with no control groups (no skip rule) runs 1 search, 2 code, 3 check instead: everyone searched, then coded once.

| Exit | Where | Stop | What you do |
|---|---|---|---|
| 4 | 1 record | the standing check failed (a blind Opus code differs from the script's) | Code every script person with Opus; a `fault` item shows both codes. No stop. |
| 10 | any split | codes sent back | `run_state.py … --round sb1` (a new name each round; a round cut off part way: re-run its name to get `owed-ids.txt`, then `--ids` it); never code by hand. Then `--from <next>`. |
| 10 | 3 / 4 search | the import refused search files | Fix the file or brief the person again; import; `--from 4`. |
| 4 | 6 adopt | a control person changed | Search and code the people in `reopened.tsv`; run adopt again; a report line. No stop. |
| 4 | 7 check | the early check is over its bar | A ladder proposal with the split, the themes and one recommendation. The topic's coding and writes wait; searching goes on. |
| 4 / 5 | ladder health (STAGE5.md §5a, after every batch) | a ruled bar (4) or only a proposed bar (5) | The proposal file and a `decision` item are filed (`--file`). 4: coding and writes wait, as the early check. 5: coding goes on; Chris rules the proposed bars. |
| 4 | any coding step | topic waits on <id> | Searching is done; write the hand-over and end the leg (`DONE B`). |
| 0 | end | nothing waiting | Bills the searchers named with no stored bill, then the write (`run_recipe.py <batch>`). |

Coding a chair, ruling on a flag and writing a summary are the only judgment steps. Chair coding runs on Opus
(waves of `stage5-coder`); never Sonnet or Haiku for a chair.

## After a ruling: code some people again

As a slim leg (ruling 2026-12-03): `leg.py job --card round --profile $P --state xx --name <round> [--ids f --why f]`;
federal: `leg.py job --card federal --profile $P --unit federal`; late bills and held people: `--card finish`.

```bash
python3 -I scripts/stage5/run_state.py --profile $P --state xx --round <name> --ids <ids file> --why <why file>
python3 -I scripts/stage5/bill_table.py affected <table> <late bill ids…> --ids <ids file> --out <file>   # who a late bill moves
python3 -I scripts/stage5/rule_impact.py check --stage5 <stage5> --changes <tsv> --sides <profile sides> --out <run.json> --log <log.tsv>   # before ANY rung change: reference/rule-impact.md
python3 -I scripts/stage5/rule_impact.py unsupported --stage5 <stage5> --sides <profile sides>   # after the re-code, and before a topic opens: placements left with no support
python3 -I scripts/stage5/two_chambers.py --findings <staging findings> --against data/source-store/findings --days 60   # before each merge, and again on data/source-store/findings before summaries: `OPPOSITE` = a motion of the same day was taken for the final vote, so use the vote on passage; a person in both chambers on one day holds a namesake's votes. Remove those votes (move one only when the chamber list has exactly one person of that surname), add a data-error row, and check the member id map for two LegiScan ids matched by name
python3 -I scripts/stage5/early_votes.py --findings <staging findings, or data/source-store/findings> --member-ids <member-ids.tsv>   # before each merge: a vote from before the person took office is a predecessor's with the same surname. Look up each listed start date (a returning member or a second LegiScan record is listed too), then drop the early votes and add a data-error row
```

## One-person cases never stop a run

A disagreement about where one person sits is listed in `<stage5>/one-person-cases.tsv`. A seat cause
(`yes-both-sides-of-middle`, `coders-disagree`, `fresh-vs-saved-code`) holds the person: not coded, not written, so the
spoke stays blank (STAGE5 §4b). `summary-checkers-disagree` does not hold; the summary is withheld instead. `bill_table.py questions` and `summary-write.ts` add theirs; add any other by hand
(coders who still disagree: `--cause coders-disagree`; a re-test whose fresh code disagrees with the saved one: `--cause fresh-vs-saved-code`).

```bash
python3 -I scripts/stage5/one_person.py add --stage5 <stage5> --person <id> --unit xx --cause <key> --findings id,id --sides "<code>|<why>" "<code>|<why>" --from <tool>
python3 -I scripts/stage5/one_person.py group --stage5 <stage5>       # end of each state, before the lessons step; --min 1 when Chris asks about a small group
python3 -I scripts/stage5/one_person.py held --stage5 <stage5>        # who the hold keeps out of coding and the write
python3 -I scripts/stage5/one_person.py recode --stage5 <stage5> --cause <key> --out <ids file>   # only once the ruling is active: releases the hold
```

`group` prints a `npm run rulings -- propose` command for each group of 3+ people with no proposal: replace every `<SESSION WRITES ...>`, run it.

## Write

```bash
python3 -I scripts/stage5/run_recipe.py <batch> [--from N] [--to 12]
```

Stops at an agent or hand step (exit 10, with the `--from` to resume). Then the desk runs `desk.py write --profile $P
--state xx --auto` (check, write, verify, read back, approve); exit 4 is a held batch on the list.
Last, `npx tsx --env-file=.env scripts/stage5/check-explained.ts --topic <key> --codes <stage5>/codes`: `DIFFERS` is a
recode that was never saved, or a row with no code file. `PAGES`: run `npm run page -- sync`, then again (SOURCE-STORE.md "Web pages"). `MISSING ... doesnt-fit` means section 7b
(position summaries) is still owed for people whose evidence fits no rung (STAGE5.md step 16). A topic's first write: STAGE5.md "A topic's first write".

## Checks and commit

```bash
python3 -I scripts/stage5/bill_table.py check <table> --ids <ids file>     # also run by A8 and B1
python3 -I scripts/stage5/check_fill_quotes.py …                           # quote check; A6 runs it with its control
python3 -I scripts/stage5/check_tools.py                                   # the tools' own checks (123)
git add --pathspec-from-file=<list> && git commit -F <message file>        # explicit paths; never `git add -A`
git diff --cached | grep -iE "api[_-]?key|secret|token|password"          # secret scan: expect no output; .env stays ignored
```
