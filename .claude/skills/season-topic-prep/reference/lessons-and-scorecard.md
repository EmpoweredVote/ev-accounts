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
   | a check that should have caught it earlier | a step lesson for that check set (`--stage` names the set, e.g. `batch-write`) |
   | the impact check (a `verify` miss, an overruled sign, an unwarned seat move) | a lesson file, as [rule-impact.md](rule-impact.md) "Apply, then learn" says |
| a bill-reader miss (a calibration, a practice run, or Chris overturning a reader-settled bill) | the cause it belongs to, as [bill-reader-learning.md](bill-reader-learning.md) says, and one lesson file per run |

3. The first four are edited in the same run. A step lesson is only filed: it records the run, what happened, and
   the change it suggests. File it with `npm run lessons -- add --topic <key> --stage <n> [--unit <u>] --what "<text>" --change "<text>"`
   (from `backend/`), never by hand.
4. Never write a person's name in a lesson. This repo is public.

## The review

Run it when `npm run lessons -- due` exits 1 (5 or more lessons waiting), or once per season, whichever comes first.

- A lesson seen in two or more runs (`seen_in`) becomes a change to the skill's text, in one pull request for Chris.
- **A mistake that reached saved data, or a wrong result that was reported, does not wait for a second run** (Chris,
  2026-12-22: "make sure to add these learnings automatically so we don't make the same mistake later"). The session that
  finds it fixes it in the same piece of work, without being asked: a test that fails on the old code, then the fix in
  the tool or gate, then the rule in the skill text, in one pull request. A note alone is not a fix. Then look for the
  same mistake in what is already saved.
- A lesson already fixed, or not seen again for a season, is deleted.
- Before merging a review, or any pull request that changes only lessons, skill text or templates, run the Stage 5
  suite locally (`python3 backend/scripts/stage5/check_tools.py`, with `backend/node_modules/.bin` on PATH). CI skips
  it for such a change, and some checks read the skill's templates: card A's length check failed on master after
  #2341, and nothing caught it (2026-12-21).
- Say in the pull request whether the skill text grew. It should get shorter or stay the same size where possible;
  a review that only adds is flagged.

## The scorecard row

Stage 5 adds its row by itself: `close_state.py` (leg B) calls the scorecard with the counts it measured. Every other
stage, and each `research-stances` run, adds its own row as the last act:

```
python3 -I backend/scripts/stage5/scorecard.py add --topic <k> --stage <s> [--unit <xx>] --session <jsonl>... \
    [--in-scope N --placed N --blank N] [--proposals id,id] [--one-person N] [--lessons N] [--question-files N] \
    [--auto-writes N --checks-held N --checks-failed N --list-items N --blocking-items N --reader-settled N \
    --bill-splits N] [--out <tsv>]
```

It appends to `~/Documents/GitHub/.planning/research/scorecard.tsv` (`--out` overrides; tests refuse the default).
For Stage 5, `close_state.py` fills the list and check-set counts from `auto-yes-*.json`, the list and the bill table. Units, hours and long waits come from the transcripts. Give a count only when you measured it: a missing count is left empty, never 0. A file with a different
header is refused (exit 2).

What `questions` counts, exactly: the `AskUserQuestion` tool calls in the `--session` transcripts, plus
`--question-files N`, the STOP question files the run wrote. A question asked in plain chat text is **not** counted.
For Stage 5, `close_state.py` (leg B) fills three counts itself, over the window from the sessions' first turn to
their last:

- `questions`: the `AskUserQuestion` calls, plus the larger of the `<xx>/desk/QUESTION-*.md` files changed in the window and the `question` list items raised in it, plus the `bill-split` items raised in it.
- `one_person`: the rows of `<stage5>/one-person-cases.tsv` for this unit dated, by local day (the day `one_person.py` writes), inside the window (rows,
  not people).
- `proposal_ids`: the proposals under `<local root>/proposals/` raised or answered in the window (an accepted one has
  left the folder).

The run never grades its own questions: the tracker counts the proposals answered `--already`.
