# The ladder wording test

Run this before the owner sees a new or changed ladder, and again after any change to a rung. It costs about
5,000 tokens a reader. Learned on `education-library-books`, 2026-12-22.

## Write the rungs first
- A rung says **what happens to the thing the topic is about**, not which step of a process comes next.
- No rung uses a word whose meaning is the dispute (for example "explicit" or "unsafe"). Describe the rule. An
  explanation quotes the rule's own words for what it bans.
- Two neighbours never lean on the same verb or the same person's choice ("a parent blocks" beside "a parent permits").

## Clean readers only
A subagent is **not** a blind reader: it receives the owner's messages and the project memory. Start each reader as a
separate session, from an empty folder, with the whole exam on standard input:

```bash
claude -p --safe-mode --setting-sources "" --strict-mcp-config --tools "" --no-session-persistence \
  --output-format json --model <haiku|sonnet|opus> < prompt.md > raw-<model>-<n>.json
```

Control, run first: ask one such session what it knows about the user, the project and earlier messages. If it knows
anything about the topic, stop. Run the readers at the same time, two on each model.

## The exam
Write `exam.json` (pass marks and expected answers) before any reader runs. Use new opinions in every round.
1. **Neighbours:** each reader says how each pair differs and marks it easy or unclear. Pass: 22 of 24 easy, and no
   pair below 5 of 6.
2. **Opinions:** twelve everyday opinions, each placed on one rung. Pass: 10 of 12 on the same rung for at least 4 of
   6 readers. For each rung, one opinion limits the act to some of the people covered (younger grades, one place).
3. **Odd words:** any word read twice, and any answer unfair to the people who would pick it.

Never re-score a run. Write down how many versions were tried: many tries make a chance pass more likely. After three
versions, take the numbers to the owner, with a real decision beside each rung, and let the owner decide.

## Then real records
Three clean readers place a held-back set of real records on the rungs, names and places removed. Report **the share
that reach a rung** beside the agreement. Blanks agree with each other: 45 of 45 records agreed on this topic, and 37
of them were blank. Read why each one is blank before blaming the rungs or the records.
