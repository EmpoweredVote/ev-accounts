# The lessons step and the scorecard row

Every stage of `season-topic-prep` and every `research-stances` run ends with this step.

1. List each surprise: something that failed, took far longer than expected, or that Chris corrected.
2. Route each one:

   | The lesson applies to | Put it in |
   |---|---|
   | one legislature or host | `backend/data/legislatures/<xx>.json` (facts only, as today) |
   | one source or site | the source store's dead-ends or traps |
   | one topic | the topic's notes in its research folder |
   | a rule Chris stated in passing | a proposal (§6.5), never a ruling |
   | a step of the skill, for every topic | a lesson file in `.claude/skills/season-topic-prep/lessons/` |
| the impact check (a `verify` miss, an overruled sign, an unwarned seat move) | a lesson file, as [rule-impact.md](rule-impact.md) "Apply, then learn" says |

3. The first four are edited in the same run. A step lesson is only filed: it records the run, what happened, and
   the change it suggests. File it with `npm run lessons -- add --topic <key> --stage <n> [--unit <u>] --what "<text>" --change "<text>"`
   (from `backend/`), never by hand.
4. Never write a person's name in a lesson. This repo is public.

## The review

Run it when `npm run lessons -- due` exits 1 (5 or more lessons waiting), or once per season, whichever comes first.

- A lesson seen in two or more runs (`seen_in`) becomes a change to the skill's text, in one pull request for Chris.
- A lesson already fixed, or not seen again for a season, is deleted.
- Say in the pull request whether the skill text grew. It should get shorter or stay the same size where possible;
  a review that only adds is flagged.

## The scorecard row

Stage 5 adds its row by itself: `close_state.py` (leg B) calls the scorecard with the counts it measured. Every other
stage, and each `research-stances` run, adds its own row as the last act:

```
python3 -I backend/scripts/stage5/scorecard.py add --topic <k> --stage <s> [--unit <xx>] --session <jsonl>... \
    [--in-scope N --placed N --blank N] [--proposals id,id] [--one-person N] [--lessons N] [--question-files N] \
    [--out <tsv>]
```

It appends to `~/Documents/GitHub/.planning/research/scorecard.tsv` (override with `--out`; under `STAGE5_TEST=1`,
which `check_tools.py` sets, the default is refused). Units, hours and waits of 5 minutes or more come from the
transcripts. Give a count only when you measured it: a missing count is left empty, never 0. A file with a different
header is refused (exit 2).

What `questions` counts, exactly: the `AskUserQuestion` tool calls in the `--session` transcripts, plus
`--question-files N`, the STOP question files the run wrote. A question asked in plain chat text is **not** counted.
For Stage 5, `close_state.py` (leg B) fills three counts itself, over the window from the sessions' first turn to
their last:

- `questions`: the `AskUserQuestion` calls, plus the `<xx>/desk/QUESTION-*.md` files last changed in the window.
- `one_person`: the rows of `<stage5>/one-person-cases.tsv` for this unit dated, by local day (the day `one_person.py` writes), inside the window (rows,
  not people).
- `proposal_ids`: the ids of the files under `<local root>/proposals/` last changed in the window (raised or answered
  then). A proposal accepted in the window has left `proposals/` and is not listed. Empty when the local root is absent.

The spec's column "of them already answered by a precedent" is not written by the run: the skill that asks must never
grade itself. `proposal_ids` records which proposals the run raised. The tracker counts those whose answer is "already
ruled" (`npm run rulings -- answer ... --already`).
